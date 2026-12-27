const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const rootDir = path.join(__dirname, '..');
const publicDir = path.join(rootDir, 'public');
const iconsDir = path.join(publicDir, 'icons');
const faviconPath = path.join(rootDir, 'src', 'app', 'favicon.ico');
const sourcePath = path.join(__dirname, 'assets', 'riwaj-logo-source.jpg');

if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

// Notification badge SVG fallback matching the RIWAJ brand logo (ring + RIWAJ + divider)
const badgeIconSvg = `<svg width="96" height="96" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg">
  <circle cx="48" cy="48" r="44" fill="none" stroke="#FFFFFF" stroke-width="3.2"/>
  <text x="48" y="51" font-family="'Outfit', 'Arial Narrow', Arial, sans-serif" font-size="22" font-weight="800" letter-spacing="0.5" text-anchor="middle" fill="#FFFFFF">RIWAJ</text>
  <line x1="25" y1="60" x2="71" y2="60" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
</svg>`;

// Extracts the exact RIWAJ lettering and ring from the official round logo as a crisp
// monochrome white silhouette on a transparent background (required by Android/Chrome badges).
async function buildBrandBadge(logoBuffer, size) {
  const { data, info } = await sharp(logoBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const mask = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    let alpha = 0;
    if (a > 120 && lum > 105) {
      alpha = Math.min(255, Math.round(((lum - 105) / 65) * 255));
    }
    mask[i] = 255;
    mask[i + 1] = 255;
    mask[i + 2] = 255;
    mask[i + 3] = alpha;
  }

  // Slight crispness boost + matching circular ring so it stays sharp at tiny 24px status-bar sizes
  const ringOverlay = Buffer.from(
    `<svg width="${size}" height="${size}" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg">
      <circle cx="48" cy="48" r="44.2" fill="none" stroke="#FFFFFF" stroke-width="2.4"/>
    </svg>`
  );

  const extracted = await sharp(mask, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .resize(size, size, { kernel: 'lanczos3' })
    .png()
    .toBuffer();

  return sharp(extracted)
    .composite([{ input: await sharp(ringOverlay).resize(size, size).png().toBuffer() }])
    .png({ compressionLevel: 9 });
}

// Cuts the round logo out of its square photo background.
async function buildRoundLogo() {
  const { width } = await sharp(sourcePath).metadata();
  const center = width / 2;
  const mask = Buffer.from(
    `<svg width="${width}" height="${width}"><circle cx="${center}" cy="${center}" r="${center - 2}" fill="#fff"/></svg>`
  );
  return sharp(sourcePath)
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

// Burgundy taken from the logo itself, for icons that must be fully opaque.
async function sampleLogoBackground() {
  const { data } = await sharp(sourcePath)
    .extract({ left: 500, top: 150, width: 80, height: 40 })
    .resize(1, 1)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { r: data[0], g: data[1], b: data[2], alpha: 1 };
}

function resizeLogo(logo, size) {
  return sharp(logo)
    .resize(size, size, { kernel: 'lanczos3' })
    .sharpen({ sigma: 0.5 })
    .png({ compressionLevel: 9 });
}

// Square opaque icon with the logo centered, filling `scale` of the width.
async function buildOpaqueIcon(logo, background, size, scale) {
  const logoSize = Math.round(size * scale);
  return sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: await resizeLogo(logo, logoSize).toBuffer() }])
    .png({ compressionLevel: 9 });
}

// An ICO file is a small directory header followed by embedded PNG images.
function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  let offset = header.length + images.length * 16;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size, 0);
    entry.writeUInt8(size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });

  return Buffer.concat([header, ...entries, ...images.map(({ data }) => data)]);
}

async function generate() {
  console.log('Generating logo, favicon and PWA icons...');

  const logo = await buildRoundLogo();
  const background = await sampleLogoBackground();

  // Site logo used in the navbar and footer
  await resizeLogo(logo, 256).png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 }).toFile(path.join(publicDir, 'riwaj-logo.png'));
  console.log('✓ riwaj-logo.png generated');

  // Favicon
  const faviconImages = await Promise.all(
    [16, 32, 48].map(async (size) => ({
      size,
      data: await resizeLogo(logo, size).toBuffer(),
    }))
  );
  fs.writeFileSync(faviconPath, buildIco(faviconImages));
  console.log('✓ favicon.ico generated');

  // App icons with transparent corners
  for (const size of [192, 512]) {
    await resizeLogo(logo, size).toFile(path.join(iconsDir, `icon-${size}x${size}.png`));
    console.log(`✓ icon-${size}x${size}.png generated`);
  }

  // Apple touch icon: iOS paints transparency black, so it must be opaque
  const appleIcon = await buildOpaqueIcon(logo, background, 180, 0.94);
  await appleIcon.toFile(path.join(iconsDir, 'apple-touch-icon.png'));
  console.log('✓ apple-touch-icon.png generated');

  // Maskable icons: the logo stays inside the central 80% safe zone
  for (const size of [192, 512]) {
    const maskableIcon = await buildOpaqueIcon(logo, background, size, 0.8);
    await maskableIcon.toFile(path.join(iconsDir, `icon-maskable-${size}x${size}.png`));
    console.log(`✓ icon-maskable-${size}x${size}.png generated`);
  }

  // Notification badges extracted directly from the official RIWAJ logo
  for (const size of [96, 72]) {
    const badge = await buildBrandBadge(logo, size);
    await badge.toFile(path.join(iconsDir, `badge-${size}x${size}.png`));
    console.log(`✓ badge-${size}x${size}.png generated`);
  }

  fs.writeFileSync(path.join(iconsDir, 'badge.svg'), badgeIconSvg);
  console.log('All icons generated successfully!');
}

generate().catch((err) => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
