"""Build the extension from the release tag and maintain its download link."""
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

START = "<!-- floatwave-download -->"
END = "<!-- /floatwave-download -->"


def package(ref, version, path):
    def read(name):
        return subprocess.check_output(["git", "show", f"{ref}:{name}"])

    manifest = json.loads(read("manifest.json"))
    manifest["version"] = version
    # Include runtime-injected JS and panel dependencies outside the manifest.
    files = {"pip.js", "audio-panel.js", "audio-panel.css",
             manifest["background"]["service_worker"],
             manifest["side_panel"]["default_path"],
             *manifest["icons"].values(), *manifest["action"]["default_icon"].values()}
    for script in manifest["content_scripts"]:
        files.update(script.get("js", []))
        files.update(script.get("css", []))
    if "default_locale" in manifest:
        files.update(["_locales/en/messages.json", "_locales/cs/messages.json"])
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
        for name in sorted(files):
            archive.writestr(name, read(name))


def notes(body, url):
    original = re.sub(re.escape(START) + ".*?" + re.escape(END), "", body, flags=re.S).lstrip()
    return f"""{START}
## [⬇ Download Floatwave for Chrome · Stáhnout pro Chrome (ZIP)]({url})

Keep watching while you switch tabs. Floatwave keeps videos from YouTube, Kick, Twitch and Instagram above other windows and gives you volume and EQ controls.

**Install** · Extract the ZIP, open `chrome://extensions`, enable **Developer mode**, then choose **Load unpacked** and select the extracted folder.

**Česky** · Sleduj video z YouTube, Kicku, Twitche nebo Instagramu v plovoucím okně i při přepínání karet. Hlasitost a ekvalizér najdeš v panelu Zvuk.

**Instalace** · Rozbal ZIP, otevři `chrome://extensions`, zapni **Režim pro vývojáře**, klikni na **Načíst rozbalené** a vyber rozbalenou složku.
{END}

{original}""".rstrip()


def publish(tag, event):
    def release():
        return json.loads(subprocess.check_output(
            ["gh", "release", "view", tag, "--json", "assets,body,url"]))

    name = f"youtube-anywhere-{tag}.zip"
    data = release()
    with tempfile.TemporaryDirectory() as tmp:
        # Backfill the description without replacing an existing download.
        if event != "push" or not any(a["name"] == name for a in data["assets"]):
            path = Path(tmp, name)
            package(f"refs/tags/{tag}", tag.lstrip("vV"), path)
            subprocess.run(["gh", "release", "upload", tag, str(path), "--clobber"], check=True)
            data = release()
        if not any(a["name"] == name for a in data["assets"]):
            raise RuntimeError(f"Missing release asset: {name}")
        url = data["url"].replace("/releases/tag/", "/releases/download/") + "/" + name
        body = notes(data["body"] or "", url)
        if body != data["body"]:
            file = Path(tmp, "notes.md")
            file.write_text(body, encoding="utf-8")
            subprocess.run(["gh", "release", "edit", tag, "--notes-file", str(file)], check=True)


if __name__ == "__main__":
    publish(*sys.argv[1:])
