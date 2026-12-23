package ph.taevago.app;

import android.os.Bundle;
import android.os.Build;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.enableEdgeToEdge(getWindow());
        // The app deliberately uses a light canvas, independent of system mode.
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightStatusBars(true);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightNavigationBars(true);
        // API 24–25 cannot render dark navigation icons.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            getWindow().setNavigationBarColor(0xFF172B2B);
        }
    }
}
