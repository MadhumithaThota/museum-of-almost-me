# Troubleshooting

## Windows `.amplify` File-Locking During `npx.cmd ampx sandbox`

### Symptom / Error

Running `npx.cmd ampx sandbox` fails during Lambda bundling with `[FailedToBundleAsset]` and an `EPERM` rename error:

```text
[FailedToBundleAsset]
Error: EPERM: operation not permitted, rename 'D:\Projects\museum-of-almost-me\.amplify\artifacts\cdk.out\bundling-temp-...-building' -> '...'
```

### Root Cause

Windows Defender real-time scanning and VS Code file watchers lock the newly generated `.amplify\artifacts\cdk.out\bundling-temp-*` directory at the exact moment AWS CDK attempts to rename it.

### Solution

1. **Exclude `.amplify` in Windows Security:**
   - Open **Windows Security → Virus & threat protection → Manage settings → Exclusions → Add an exclusion → Folder**, and add:
     `D:\Projects\museum-of-almost-me\.amplify`
   - Or run the following in an **Administrator PowerShell** window:
     ```powershell
     Add-MpPreference -ExclusionPath "D:\Projects\museum-of-almost-me\.amplify"
     ```

2. **Exclude `.amplify` from VS Code watchers and search:**
   Add `"files.watcherExclude"` and `"search.exclude"` as top-level properties in your VS Code `settings.json` (do **not** wrap them in an extra `{ ... }` block):
   ```json
   "files.watcherExclude": {
     "**/.amplify/**": true
   },
   "search.exclude": {
     "**/.amplify/**": true
   }
   ```

3. **Clear the stale `.amplify` cache and restart the sandbox:**
   ```cmd
   rmdir /s /q .amplify
   npx.cmd ampx sandbox
   ```

### Verification

`npx.cmd ampx sandbox` completes Lambda bundling without `EPERM` errors, deploys the backend stack, and writes `amplify_outputs.json` to the project root.
