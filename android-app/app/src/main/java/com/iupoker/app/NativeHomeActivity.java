package com.iupoker.app;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.content.SharedPreferences;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.content.Context;
import android.widget.*;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final String SUPABASE = "https://qbwsaahlkovrejwliefv.supabase.co";
    private static final String API_KEY = "sb_publishable_IUeH0RsYhkHpsBflAPo1WQ_1VVPbsAK";
    private static final String PREFS = "iu_poker_native_session";
    private static final int BG = Color.rgb(12,12,14), PANEL = Color.rgb(28,26,23), GOLD = Color.rgb(224,190,112);
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private LinearLayout root;
    private EditText emailField, passwordField, confirmField;
    private TextView status;
    private boolean registering = false;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LOW_PROFILE);
        String token = prefs().getString("access_token", null);
        if (token != null) showLobby(); else showAuth();
    }

    private SharedPreferences prefs() { return getSharedPreferences(PREFS, MODE_PRIVATE); }
    private int dp(float v) { return (int)(v * getResources().getDisplayMetrics().density + .5f); }
    private GradientDrawable shape(int color, int stroke, int radius) {
        GradientDrawable d = new GradientDrawable(); d.setColor(color); d.setCornerRadius(dp(radius));
        if (stroke != 0) d.setStroke(dp(1), stroke); return d;
    }
    private TextView text(String value, int size, int color, boolean bold) {
        TextView t = new TextView(this); t.setText(value); t.setTextSize(size); t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD); return t;
    }
    private LinearLayout column() { LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); return l; }
    private void base(String title, String subtitle) {
        root = column(); root.setBackgroundColor(BG); root.setPadding(dp(24), dp(26), dp(24), dp(22));
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        ScrollView scroll = new ScrollView(this); scroll.setFillViewport(true); scroll.addView(root);
        setContentView(scroll);
        TextView brand = text("IU POKER", 29, GOLD, true); brand.setLetterSpacing(.12f);
        brand.setGravity(Gravity.CENTER); root.addView(brand, new LinearLayout.LayoutParams(-1, dp(58)));
        TextView heading = text(title, 21, Color.WHITE, true); heading.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams hp = new LinearLayout.LayoutParams(-1, -2); hp.topMargin = dp(22); root.addView(heading, hp);
        TextView sub = text(subtitle, 13, 0xffb9b1a3, false); sub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-1, -2); sp.topMargin = dp(8); sp.bottomMargin = dp(22); root.addView(sub, sp);
    }
    private EditText field(String hint, int inputType) {
        EditText e = new EditText(this); e.setSingleLine(true); e.setTextColor(Color.WHITE);
        e.setHintTextColor(0xff88837b); e.setHint(hint); e.setTextSize(15); e.setInputType(inputType);
        e.setPadding(dp(14), 0, dp(14), 0); e.setBackground(shape(PANEL, 0xff514638, 10));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(52)); p.bottomMargin = dp(12); root.addView(e,p); return e;
    }
    private Button button(String label, boolean primary, Runnable action) {
        Button b = new Button(this); b.setText(label); b.setTextSize(14); b.setAllCaps(false);
        b.setTextColor(primary ? 0xff17120a : Color.WHITE);
        b.setBackground(shape(primary ? GOLD : PANEL, primary ? GOLD : 0xff62543c, 10));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(50)); p.bottomMargin = dp(12);
        root.addView(b,p); b.setOnClickListener(v -> action.run()); return b;
    }
    private void showAuth() {
        registering = false;
        base("Entre na sua conta", "Acesse sua conta IU POKER");
        emailField = field("E-mail", 33);
        passwordField = field("Senha", 129);
        confirmField = field("Confirmar senha", 129); confirmField.setVisibility(View.GONE);
        status = text("", 13, 0xffff9b91, false); root.addView(status);
        button("ENTRAR", true, () -> authenticate(false));
        button("CRIAR CONTA", false, () -> { registering = !registering; confirmField.setVisibility(registering ? View.VISIBLE : View.GONE); status.setText(registering ? "Preencha os campos para criar sua conta." : ""); });
        TextView note = text("Aplicativo Android nativo · conexão segura com sua conta IU POKER", 11, 0xff89837a, false);
        note.setGravity(Gravity.CENTER); root.addView(note);
    }
    private void authenticate(boolean ignored) {
        final String email = emailField.getText().toString().trim();
        final String pass = passwordField.getText().toString();
        final boolean create = registering;
        if (email.isEmpty() || pass.length() < 6) { status.setText("Informe o e-mail e uma senha com pelo menos 6 caracteres."); return; }
        if (create && !pass.equals(confirmField.getText().toString())) { status.setText("As senhas não conferem."); return; }
        status.setText("Conectando com segurança...");
        worker.execute(() -> {
            try {
                JSONObject body = new JSONObject(); body.put("email", email); body.put("password", pass);
                JSONObject result = request(create ? "/auth/v1/signup" : "/auth/v1/token?grant_type=password", "POST", body, null);
                String token = result.optString("access_token", "");
                if (!token.isEmpty()) {
                    prefs().edit().putString("access_token", token).putString("refresh_token", result.optString("refresh_token", "")).putString("user_id", result.optJSONObject("user") == null ? "" : result.optJSONObject("user").optString("id", "")).apply();
                    runOnUiThread(this::showLobby);
                } else if (create) {
                    runOnUiThread(() -> status.setText("Cadastro enviado. Se a confirmação de e-mail estiver ativa, confirme seu endereço e depois entre."));
                } else {
                    runOnUiThread(() -> status.setText("Não foi possível iniciar a sessão."));
                }
            } catch (Exception ex) { runOnUiThread(() -> status.setText(messageFor(ex))); }
        });
    }
    private JSONObject request(String path, String method, JSONObject body, String token) throws Exception {
        HttpURLConnection c = (HttpURLConnection)new URL(SUPABASE + path).openConnection();
        c.setRequestMethod(method); c.setConnectTimeout(15000); c.setReadTimeout(15000);
        c.setRequestProperty("apikey", API_KEY); c.setRequestProperty("Content-Type", "application/json");
        if (token != null) c.setRequestProperty("Authorization", "Bearer " + token);
        if (body != null) { c.setDoOutput(true); try(OutputStream out=c.getOutputStream()){ out.write(body.toString().getBytes(StandardCharsets.UTF_8)); } }
        int code = c.getResponseCode(); InputStream stream = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream(); byte[] buf = new byte[4096]; int n;
        while ((n=stream.read(buf))>0) bytes.write(buf,0,n); c.disconnect();
        JSONObject data = new JSONObject(bytes.toString("UTF-8"));
        if (code < 200 || code >= 300) throw new IOException(data.optString("msg", data.optString("message", data.optString("error_description", "Falha na autenticação ("+code+")."))));
        return data;
    }
    private String messageFor(Exception e) { String m=e.getMessage(); return m == null ? "Falha de conexão. Tente novamente." : m; }

    private void showLobby() {
        base("Bem-vindo ao IU POKER", "Sua conta está conectada ao mesmo serviço usado pelo site.");
        TextView connected = text("CONTA CONECTADA", 12, 0xff8bd49b, true); connected.setGravity(Gravity.CENTER);
        root.addView(connected);
        LinearLayout card = column(); card.setPadding(dp(16),dp(18),dp(16),dp(18)); card.setBackground(shape(PANEL,0xff55472f,14));
        TextView real = text("MODO REAL", 18, GOLD, true); real.setGravity(Gravity.CENTER); card.addView(real);
        TextView realSub = text("A carteira e os recursos financeiros serão consultados diretamente no backend, sem saldo fictício.", 13, 0xffd4cec2, false); realSub.setGravity(Gravity.CENTER); card.addView(realSub);
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1,-2); cp.topMargin=dp(18); cp.bottomMargin=dp(14); root.addView(card,cp);
        LinearLayout learn = column(); learn.setPadding(dp(16),dp(18),dp(16),dp(18)); learn.setBackground(shape(PANEL,0xff4d6342,14));
        TextView demo = text("APRENDER",18,0xffb9e1a8,true); demo.setGravity(Gravity.CENTER); learn.addView(demo);
        TextView demoSub = text("Modo de prática",13,0xffd4cec2,false); demoSub.setGravity(Gravity.CENTER); learn.addView(demoSub);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1,-2); lp.bottomMargin=dp(18); root.addView(learn,lp);
        TextView phase = text("PRIMEIRA ETAPA NATIVA",11, GOLD,true); phase.setGravity(Gravity.CENTER); root.addView(phase);
        TextView info = text("Login e estrutura inicial do lobby já são telas Android nativas. A mesa, os controles de aposta, o motor de jogo e as telas financeiras ainda precisam ser reconstruídos e testados nesta versão Android.",13,0xffb9b1a3,false);
        info.setGravity(Gravity.CENTER); LinearLayout.LayoutParams ip=new LinearLayout.LayoutParams(-1,-2); ip.topMargin=dp(10); ip.bottomMargin=dp(20); root.addView(info,ip);
        button("SAIR DA CONTA", false, () -> { prefs().edit().clear().apply(); showAuth(); });
    }
    @Override public void onBackPressed() { if (prefs().getString("access_token", null) != null) showLobby(); else super.onBackPressed(); }
    @Override protected void onDestroy() { worker.shutdownNow(); super.onDestroy(); }
}
