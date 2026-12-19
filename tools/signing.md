# Signing the Windows installer

Unsigned, Windows shows "Windows protected your PC" / "Unknown publisher" when people install Lootsmith.
A code signing certificate removes that, and Overwolf asks for one. The build is already set up: once a
certificate is there, `npm run dist` signs the app, its uninstaller and the installer by itself.

## Option A: a certificate file (.pfx) from a certificate seller

1. Buy an OV or EV code signing certificate (Sectigo, SSL.com, DigiCert and others; roughly £70–£400 a year).
   Since 2023 most come on a USB key or in the seller's cloud rather than as a plain file: ask for one that
   works with electron-builder, or use option B.
2. Before building, in PowerShell:

   ```powershell
   $env:CSC_LINK = "C:\path\to\certificate.pfx"
   $env:CSC_KEY_PASSWORD = "the certificate password"
   npm run dist
   ```

   Never put the certificate or its password in this folder or in package.json.

## Option B: Azure Trusted Signing (cheapest, about $10 a month)

1. Create a Trusted Signing account and certificate profile in Azure (it checks who you are first).
2. Add to `build.win` in package.json, with your own values:

   ```json
   "azureSignOptions": { "publisherName": "…", "endpoint": "https://….codesigning.azure.net/", "certificateProfileName": "…", "codeSigningAccountName": "…" }
   ```

3. Sign in before building (`az login`, or set AZURE_TENANT_ID, AZURE_CLIENT_ID and AZURE_CLIENT_SECRET), then `npm run dist`.

## Check

Right-click the built `dist\Lootsmith-Setup-<version>.exe` › Properties › Digital Signatures: your name should be listed.
New certificates still build Windows' trust over the first few hundred downloads; EV certificates skip that wait.
