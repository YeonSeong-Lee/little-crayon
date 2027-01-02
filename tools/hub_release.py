"""Prepare the Little Crayon model and its static Hugging Face Space, or publish both."""

import argparse
import base64
import hashlib
import io
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
HUB = "https://huggingface.co"
MODEL_FILES = (
    "SKILL.md", "agents/openai.yaml", "scripts/render.cjs",
    "assets/crayon.js", "assets/subject.js", "assets/sketch.js", "assets/imagine.js",
    "assets/sketch.bin", "assets/deeplab.bin", "assets/saliency.bin",
    "assets/SKETCH.txt", "assets/MODEL.txt", "assets/SALIENCY.txt", "assets/Apache-2.0.txt",
)


def prepare(output, repo):
    """Build both repositories from the same checked, offline distribution."""
    if not re.fullmatch(r"[A-Za-z0-9_-]+/[A-Za-z0-9_-]+", repo):
        raise ValueError("Invalid owner or repository name")
    resources = ROOT / "huggingface"
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    archive = (ROOT / "little-crayon.zip").read_bytes()
    if ("data:application/zip;base64," + base64.b64encode(archive).decode() not in html
            or html.count("<!--HUB_MODEL-->") != 1 or "connect-src 'none'" not in html):
        raise ValueError("Rebuild index.html and little-crayon.zip together before release")
    with ZipFile(io.BytesIO(archive)) as z:
        names = ["little-crayon/" + name for name in MODEL_FILES]
        if sorted(z.namelist()) != sorted(names):
            raise ValueError("Unexpected files in the skill package")
        files = {name: z.read("little-crayon/" + name) for name in MODEL_FILES}
    if not files["assets/sketch.bin"].startswith(b"KCF3"):
        raise ValueError("Expected KCF3 weights")
    for name, data in files.items():
        if name.startswith("assets/") and name.endswith(".js") and data.decode() not in html:
            raise ValueError("HTML and ZIP disagree on " + name)
    for key, name in (("weights", "deeplab"), ("saliency", "saliency"), ("sketch", "sketch")):
        loc = re.search(fr'data-{key}="(\d+):(\d+)"', html)
        if not loc or archive[int(loc[1]):int(loc[2])] != files["assets/" + name + ".bin"]:
            raise ValueError("Broken model offset for " + name)

    link = (f'<a href="{HUB}/{repo}" target="_blank" rel="noopener noreferrer" '
            'aria-label="Hugging Face에서 꼬마손 모델 보기">모델 보기 ↗</a>')
    files["examples.png"] = (resources / "examples.png").read_bytes()
    files["SHA256SUMS"] = "".join(
        f"{hashlib.sha256(data).hexdigest()}  {name}\n"
        for name, data in sorted(files.items()) if name.endswith(".bin")
    ).encode()
    image = f"{HUB}/{repo}/resolve/main/examples.png"
    default_image = f"{HUB}/seongyle/little-crayon/resolve/main/examples.png"
    space_html = html.replace("<!--HUB_MODEL-->", link).replace(default_image, image)
    bundles = {"model": files, "space": {"index.html": space_html.encode()}}
    output.mkdir(parents=True, exist_ok=False)
    for kind, bundle in bundles.items():
        card = (resources / (kind + ".md")).read_text(encoding="utf-8")
        bundle["README.md"] = card.replace("{{repo}}", repo).encode()
        for name, data in bundle.items():
            path = output / kind / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        print(kind, len(bundle), "files", sum(map(len, bundle.values())), "bytes", flush=True)
    return bundles


def publish(output, name, token_stdin):
    from huggingface_hub import HfApi, get_token

    token = sys.stdin.read().strip() if token_stdin else get_token()
    if not token:
        raise SystemExit("A Hugging Face write token is required.")
    api = HfApi(endpoint=HUB, token=token)
    user = api.whoami()
    repo = user["name"] + "/" + name
    if ((user.get("auth") or {}).get("accessToken") or {}).get("role") == "read":
        raise SystemExit("The token is read-only.")
    bundles = prepare(output, repo)
    # Never add, replace, or remove files in an existing repository.
    for kind in bundles:
        if api.repo_exists(repo, repo_type=kind):
            raise SystemExit(f"Already exists: {kind} {repo}")
    for kind, files in bundles.items():
        options = {"space_sdk": "static"} if kind == "space" else {}
        location = api.create_repo(repo, repo_type=kind, private=False, exist_ok=False, **options)
        print("Created", location, flush=True)
        commit = api.upload_folder(
            repo_id=repo, repo_type=kind, folder_path=output / kind,
            allow_patterns=list(files), commit_message="Release Little Crayon KCF3 " + kind,
        )
        info = api.repo_info(repo, repo_type=kind, files_metadata=True)
        sizes = {item.rfilename: item.size for item in info.siblings}
        if info.private or info.sha != commit.oid or any(sizes.get(k) != len(v) for k,v in files.items()):
            raise RuntimeError(f"Verify {kind} {repo} before sharing")
        print("Verified", kind, repo, info.sha, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--prepare", type=Path, help="new directory for local inspection")
    mode.add_argument("--publish", action="store_true", help="create two public repos in the authenticated personal account")
    parser.add_argument("--owner", help="Hub account name used for links in a local preview")
    parser.add_argument("--name", default="little-crayon")
    parser.add_argument("--token-stdin", action="store_true", help="read a temporary token from standard input")
    args = parser.parse_args()
    if args.prepare:
        if not args.owner or args.token_stdin:
            parser.error("Specify --owner without a token for the local preview")
        prepare(args.prepare, args.owner + "/" + args.name)
    else:
        if args.owner:
            parser.error("Publishing uses the token owner's personal account")
        with TemporaryDirectory(prefix="little-crayon-") as work:
            publish(Path(work) / "release", args.name, args.token_stdin)


if __name__ == "__main__":
    main()
