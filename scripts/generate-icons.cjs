const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const root = process.cwd();
const iconSvg = path.join(root, 'icon.svg');
const logoSvg = path.join(root, 'logo.svg');
const foregroundSvg = path.join(root, 'icon-foreground.svg');

async function webIcons() {
  const icon = path.join(root, 'salman-pro-icon.png');
  const logo = path.join(root, 'salman-pro-logo.png');
  await sharp(iconSvg).resize(512, 512, { fit: 'contain' }).png().toFile(icon);
  await sharp(logoSvg).resize(512, 512, { fit: 'contain' }).png().toFile(logo);
  const www = path.join(root, 'www');
  if (fs.existsSync(www)) {
    fs.copyFileSync(icon, path.join(www, 'salman-pro-icon.png'));
    fs.copyFileSync(logo, path.join(www, 'salman-pro-logo.png'));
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
  // Use the same branded artwork for the native Android launch screen.\n  const drawable = path.join(res, 'drawable');\n  fs.mkdirSync(drawable, { recursive: true });\n  await sharp(iconSvg).resize(512, 512, { fit: 'contain' }).png().toFile(path.join(drawable, 'splash.png'));\n\n  const anydpi = path.join(res, 'mipmap-anydpi-v26');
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
