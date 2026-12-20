package com.selmanozcelik.t10fdeneme;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.TextView;

/* T10F panel indirme testi: kurulup açıldığını göstermekten başka bir şey yapmaz. İzin istemez. */
public class Main extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        TextView t = new TextView(this);
        t.setText("T10F Deneme\n\nAPK kuruldu ve açıldı.\n\nBu uygulama başka bir şey yapmaz, silebilirsin.");
        t.setTextSize(30);
        t.setTextColor(Color.WHITE);
        t.setBackgroundColor(Color.rgb(16, 20, 26));
        t.setGravity(Gravity.CENTER);
        t.setPadding(48, 48, 48, 48);
        setContentView(t);
    }
}
