package org.jamealtafasir.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.concurrent.*;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class GeminiBridge {
    private static final String ALIAS = "mansour.gemini.v1";
    private static final String ENDPOINT = "https://generativelanguage.googleapis.com/v1/interactions";
    private final SharedPreferences prefs;
    private final WebView view;
    private final ExecutorService pool = Executors.newFixedThreadPool(2);
    private final ConcurrentMap<String,Job> jobs = new ConcurrentHashMap<>();
    private volatile boolean closed;

    GeminiBridge(Context context, WebView view) {
        this.view = view;
        prefs = context.getSharedPreferences("mansour-ai", Context.MODE_PRIVATE);
    }

    private KeyStore store() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        return ks;
    }

    private synchronized String read() throws Exception {
        if (!prefs.contains("cipher")) return "";
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(Cipher.DECRYPT_MODE, store().getKey(ALIAS,null),
            new GCMParameterSpec(128, Base64.decode(prefs.getString("iv",""),Base64.NO_WRAP)));
        return new String(aes.doFinal(Base64.decode(prefs.getString("cipher",""),Base64.NO_WRAP)),StandardCharsets.UTF_8);
    }

    @JavascriptInterface public synchronized String getStatus() {
        try {
            String value=read();
            return new JSONObject().put("configured",!value.isEmpty())
                .put("source",value.isEmpty()?"none":"secure-store")
                .put("maskedHint",value.isEmpty()?"":"••••"+value.substring(value.length()-4)).toString();
        } catch(Exception ex) {return "{}";}
    }

    @JavascriptInterface public synchronized String setApiKey(String value) {
        try {
            if (closed || value==null) return "{}";
            cancelAll();
            KeyStore ks=store();
            String key=value.trim();
            if(key.isEmpty()) {
                if(!prefs.edit().clear().commit()) return "{}";
                if(ks.containsAlias(ALIAS)) ks.deleteEntry(ALIAS);
            } else {
                if(!key.matches("[!-~]{16,512}")) return "{}";
                SecretKey secret;
                if(!ks.containsAlias(ALIAS)) {
                    KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
                    generator.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                        .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
                    secret=generator.generateKey();
                } else secret=(SecretKey)ks.getKey(ALIAS,null);
                Cipher aes=Cipher.getInstance("AES/GCM/NoPadding");
                aes.init(Cipher.ENCRYPT_MODE,secret);
                byte[] cipher=aes.doFinal(key.getBytes(StandardCharsets.UTF_8));
                if(!prefs.edit().putString("cipher",Base64.encodeToString(cipher,Base64.NO_WRAP))
                    .putString("iv",Base64.encodeToString(aes.getIV(),Base64.NO_WRAP)).commit()) return "{}";
            }
            return getStatus();
        } catch(Exception ex) {return "{}";}
    }

    @JavascriptInterface public String askStream(String json) {return start(json,false);}
    @JavascriptInterface public String testConnection(String json) {return start(json,true);}
    @JavascriptInterface public void cancel(String id) {
        Job job=jobs.remove(id);
        if(job!=null) {
            job.cancelled=true;
            if(job.http!=null) job.http.disconnect();
        }
    }
    void cancelAll(){for(String id:jobs.keySet())cancel(id);}
    void close(){closed=true;cancelAll();pool.shutdownNow();}

    private String start(String json,boolean test) {
        try {
            if(closed || jobs.size()>=2 || json.length()>150000) return "";
            JSONObject arg=new JSONObject(json);
            String id=arg.getString("requestId"),model=arg.getString("model"),level=arg.getString("thinkingLevel");
            if(!id.matches("[A-Za-z0-9_-]{8,80}") || !model.matches("gemini-(helium|4-neon)") ||
                !level.matches("minimal|low|medium")) return "";
            String input=test?"Reply OK":arg.getString("input");
            String instruction=test?"Reply OK":arg.getString("systemInstruction");
            if(input.isEmpty()||input.length()>90000||instruction.length()>6000)return "";
            JSONObject payload=new JSONObject().put("model",model).put("input",input)
                .put("system_instruction",instruction).put("store",false).put("stream",true)
                .put("generation_config",new JSONObject().put("thinking_level",level).put("max_output_tokens",2048));
            Job job=new Job(id,payload);
            if(jobs.putIfAbsent(id,job)!=null)return "";
            pool.execute(job);
            return id;
        } catch(Exception ex) {return "";}
    }

    private final class Job implements Runnable {
        final String id;
        final JSONObject body;
        volatile HttpsURLConnection http;
        volatile boolean cancelled;
        int size;
        Job(String id,JSONObject body){this.id=id;this.body=body;}
        void event(String type,String text) {
            if(cancelled||closed)return;
            try {
                String data=new JSONObject().put("requestId",id).put("type",type).put("text",text).toString();
                view.post(()->{
                    if(!closed&&!cancelled) view.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('mansour-gemini-event',{detail:"+data+"}))",null);
                });
            }catch(Exception ignored){ /* No model data or request headers in logs. */ }
        }
        boolean parse(String data)throws Exception{
            if(data.isEmpty()||data.equals("[DONE]"))return false;
            JSONObject e=new JSONObject(data);
            String type=e.optString("event_type");
            if("interaction.completed".equals(type))return true;
            if("error".equals(type)||"interaction.failed".equals(type)||"interaction.cancelled".equals(type))throw new IOException();
            JSONObject delta=e.optJSONObject("delta");
            if("step.delta".equals(type)&&delta!=null&&"text".equals(delta.optString("type"))){
                String part=delta.getString("text");
                size+=part.length();
                if(size>40000)throw new IOException();
                event("delta",part);
            }
            return false;
        }
        @Override public void run(){
            try {
                String key=read();
                if(key.isEmpty())throw new IOException();
                http=(HttpsURLConnection)new URL(ENDPOINT).openConnection();
                if(cancelled||closed)return;
                http.setInstanceFollowRedirects(false);
                http.setConnectTimeout(15000);
                http.setReadTimeout(60000);
                http.setUseCaches(false);
                http.setRequestMethod("POST");
                http.setRequestProperty("Content-Type","application/json; charset=utf-8");
                http.setRequestProperty("Accept","text/event-stream");
                http.setRequestProperty("Api-Revision","2026-05-20");
                http.setRequestProperty("x-goog-api-key",key);
                http.setDoOutput(true);
                try(OutputStream os=http.getOutputStream()){os.write(body.toString().getBytes(StandardCharsets.UTF_8));}
                if(http.getResponseCode()!=200)throw new IOException();
                try(BufferedReader in=new BufferedReader(new InputStreamReader(http.getInputStream(),StandardCharsets.UTF_8))){
                    String line;
                    StringBuilder block=new StringBuilder();
                    boolean done=false;
                    while(!cancelled && (line=in.readLine())!=null){
                        if(line.isEmpty()){
                            done=parse(block.toString());
                            block.setLength(0);
                            if(done)break;
                        }else if(line.startsWith("data:")){
                            if(block.length()>0)block.append('\n');
                            block.append(line.substring(5).trim());
                            if(block.length()>200000)throw new IOException();
                        }
                    }
                    if(!done)done=parse(block.toString());
                    event(done&&size>0?"done":"error","");
                }
            }catch(Exception ex){event("error","");}
            finally{jobs.remove(id,this);if(http!=null)http.disconnect();}
        }
    }
}
