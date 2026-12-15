const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const root = process.cwd();
const iconSvg = path.join(root, 'icon.svg');
const logoSvg = path.join(root, 'logo.svg');
const foregroundSvg = path.join(root, 'icon-foreground.svg');

async function webIcons() {
  const icon = path.join(root, 'salman-plus-icon.png');
  const logo = path.join(root, 'salman-plus-logo.png');
  await sharp(iconSvg).resize(512, 512, { fit: 'contain' }).png().toFile(icon);
  await sharp(logoSvg).resize(512, 512, { fit: 'contain' }).png().toFile(logo);
  const www = path.join(root, 'www');
  if (fs.existsSync(www)) {
    fs.copyFileSync(icon, path.join(www, 'salman-plus-icon.png'));
    fs.copyFileSync(logo, path.join(www, 'salman-plus-logo.png'));
  }
}

async function androidIcons() {
  const res = path.join(root, 'android', 'app', 'src', 'main', 'res');
  if (!fs.existsSync(res)) throw new Error('Android project not found; run cap add android first.');
  const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [density, size] of Object.entries(sizes)) {
    const dir = path.join(res, 'mipmap-' + density);
    fs.mkdirSync(dir, { recursive: true });
    const png = await sharp(iconSvg).resize(size, size, { fit: 'contain' }).png().toBuffer();
    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), png);
    fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), png);
    // Adaptive launcher foreground uses the Android 108dp safe canvas at each density.
    const foreground = await sharp(foregroundSvg).resize(Math.round(size * 2.25), Math.round(size * 2.25), { fit: 'contain' }).png().toBuffer();
    fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), foreground);
  }
  const values = path.join(res, 'values');
  fs.mkdirSync(values, { recursive: true });
  fs.writeFileSync(path.join(values, 'ic_launcher_background.xml'),
    '<resources><color name="ic_launcher_background">#183AB2</color></resources>');
  // Use the same branded artwork for the native Android launch screen.
  const drawable = path.join(res, 'drawable');
  fs.mkdirSync(drawable, { recursive: true });

  // Build a centered, density-aware legacy splash and use the same artwork as
  // the Android 12+ system splash icon. The launcher and splash share icon.svg.
  const splashLogo = path.join(drawable, 'splash_logo.png');
  await sharp(iconSvg).resize(256, 256, { fit: 'contain' }).png().toFile(splashLogo);
  const splashColors = path.join(values, 'splash_colors.xml');
  fs.writeFileSync(splashColors,
    '<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="splash_background">#2446AD</color></resources>');
  const splashLayer = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/splash_background" />
    <item android:width="192dp" android:height="192dp" android:gravity="center">
        <bitmap android:src="@drawable/splash_logo" android:gravity="fill" />
    </item>
</layer-list>
`;
  fs.writeFileSync(path.join(drawable, 'salman_splash.xml'), splashLayer);

  // Apply the branded artwork to the actual Capacitor launch theme.
  const valuesDir = path.join(res, 'values');
  const stylesPath = path.join(valuesDir, 'styles.xml');
  if (!fs.existsSync(stylesPath)) throw new Error('Android styles.xml not found; cannot configure branded splash screen.');
  let styles = fs.readFileSync(stylesPath, 'utf8');
  const patchStyle = (source, styleName, items) => {
    const re = new RegExp('(<style\\s+name="' + styleName + '"[^>]*>)([\\s\\S]*?)(</style>)');
    if (!re.test(source)) throw new Error('Required Android style not found: ' + styleName);
    return source.replace(re, (whole, open, body, close) => {
      for (const [name, value] of Object.entries(items)) {
        const item = new RegExp('<item\\s+name="' + name + '">[\\s\\S]*?</item>');
        const markup = '<item name="' + name + '">' + value + '</item>';
        body = item.test(body) ? body.replace(item, markup) : body + '\n        ' + markup;
      }
      return open + body + close;
    });
  };
  styles = patchStyle(styles, 'AppTheme.NoActionBarLaunch', {
    'android:windowBackground': '@drawable/salman_splash'
  });
  fs.writeFileSync(stylesPath, styles);

  // Android 12+ draws a separate system splash icon; set it explicitly too.
  const valuesV31 = path.join(res, 'values-v31');
  fs.mkdirSync(valuesV31, { recursive: true });
  const stylesV31Path = path.join(valuesV31, 'styles.xml');
  let stylesV31 = fs.existsSync(stylesV31Path)
    ? fs.readFileSync(stylesV31Path, 'utf8')
    : '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>';
  if (!/<style\s+name="AppTheme.NoActionBarLaunch"/.test(stylesV31)) {
    stylesV31 = stylesV31.replace('</resources>', '    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">\n    </style>\n</resources>');
  }
  stylesV31 = patchStyle(stylesV31, 'AppTheme.NoActionBarLaunch', {
    'windowSplashScreenBackground': '#2446AD',
    'windowSplashScreenAnimatedIcon': '@drawable/splash_logo',
    'postSplashScreenTheme': '@style/AppTheme.NoActionBar'
  });
  fs.writeFileSync(stylesV31Path, stylesV31);

  const anydpi = path.join(res, 'mipmap-anydpi-v26');
  fs.mkdirSync(anydpi, { recursive: true });
  const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/ic_launcher_background"/><foreground android:drawable="@mipmap/ic_launcher_foreground"/></adaptive-icon>';
  fs.writeFileSync(path.join(anydpi, 'ic_launcher.xml'), adaptive);
  fs.writeFileSync(path.join(anydpi, 'ic_launcher_round.xml'), adaptive);

  // Explicitly bind the generated launcher resources in the final Android manifest.
  const manifestPath = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
  if (!fs.existsSync(manifestPath)) throw new Error('AndroidManifest.xml not found after Capacitor project generation.');
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!/<application\b[^>]*>/s.test(manifest)) throw new Error('AndroidManifest.xml has no application element.');
  manifest = manifest.replace(/<application\b([^>]*)>/s, (match, attrs) => {
    const setAttr = (source, name, value) => {
      const pattern = new RegExp('\\s+' + name + '="[^"]*"');
      return pattern.test(source) ? source.replace(pattern, ' ' + name + '="' + value + '"') : source + ' ' + name + '="' + value + '"';
    };
    let next = setAttr(attrs, 'android:icon', '@mipmap/ic_launcher');
    next = setAttr(next, 'android:roundIcon', '@mipmap/ic_launcher_round');
    return '<application' + next + '>';
  });
  fs.writeFileSync(manifestPath, manifest);
}

(async () => {
  const mode = process.argv[2];
  if (mode === '--web') await webIcons();
  else if (mode === '--android') await androidIcons();
  else throw new Error('Use --web or --android');
})().catch(err => { console.error(err); process.exit(1); });
