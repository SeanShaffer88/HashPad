# Security

## Report a problem

Open a private report through GitHub. Use the repository **Security** tab, then choose **Report a vulnerability**. Do not post a secret or a working exploit in a public issue.

## Secret scanning

Secret scanning is a repository setting. It is not a file in this tree.

To turn it on, the repository owner opens:

1. The repository **Settings** tab.
2. **Code security and analysis** in the left menu.
3. **Secret scanning**. Click **Enable**.
4. **Push protection**. Click **Enable**.

This file does not prove the setting is on. The project record states the verified state. A scan run through the GitHub connector checks current code. It does not change the setting.

## Content Security Policy

The app page sets a strict policy. Scripts and styles load from the app files only. The page allows no network connections, no frames, and no objects.

The policy allows `blob:` workers. The regex tool builds its worker from a local string. The worker runs app code only. It loads no remote code.

One exception exists. A standalone export is one single file. Its embedded copy must run its own inline scripts and styles. The export still allows no network connections, no frames, and no objects. The build script applies the exception only to the exported copy.

## Windows build

The Windows build is unsigned. No code-signing certificate exists for this project. Windows SmartScreen can warn on the first run. The README gives the exact steps. Never ask a user to turn SmartScreen off.
