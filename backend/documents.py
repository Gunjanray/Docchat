from dataclasses import dataclass
import re
from urllib.parse import quote, urlsplit


HEADING = re.compile(r"^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$")
FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,})(.*)$")
REPOSITORY = re.compile(r"[\w.-]+", re.ASCII)
MAX_CHUNK_SIZE = 2200


@dataclass(frozen=True)
class Chunk:
    path: str
    heading: str
    line_start: int
    line_end: int
    content: str


def repository_name(url: str) -> str:
    parsed = urlsplit(url.strip())
    parts = parsed.path.strip("/").split("/")
    if parsed.scheme != "https" or parsed.netloc.lower() != "github.com" or len(parts) != 2:
        raise ValueError("Enter a GitHub repository URL such as https://github.com/owner/repo.")
    parts[1] = parts[1].removesuffix(".git")
    if not all(REPOSITORY.fullmatch(part) and part not in {".", ".."} for part in parts):
        raise ValueError("Enter a valid GitHub repository URL.")
    return "/".join(parts)


def documentation_path(path: str) -> bool:
    lower = path.lower()
    return lower in {"readme.md", "readme.markdown"} or (
        lower.startswith("docs/") and lower.endswith((".md", ".markdown"))
    )


def split_document(path: str, markdown: str) -> list[Chunk]:
    chunks: list[Chunk] = []
    lines: list[str] = []
    start = 1
    size = 0
    heading = path.rsplit("/", 1)[-1]
    fence = ""

    def flush(end: int) -> None:
        nonlocal size
        content = "\n".join(lines).strip()
        if content:
            chunks.append(Chunk(path, heading, start, end, content))
        lines.clear()
        size = 0

    for number, line in enumerate(markdown.splitlines(), 1):
        marker = FENCE.match(line)
        section = HEADING.match(line) if not fence else None
        if section:
            flush(number - 1)
            heading = section.group(1)
        if marker:
            token, remainder = marker.groups()
            if not fence:
                fence = token
            elif token[0] == fence[0] and len(token) >= len(fence) and not remainder.strip():
                fence = ""
        for offset in range(0, max(1, len(line)), MAX_CHUNK_SIZE):
            part = line[offset:offset + MAX_CHUNK_SIZE]
            if lines and size + len(part) > MAX_CHUNK_SIZE:
                flush(number if offset else number - 1)
            if not lines:
                start = number
            lines.append(part)
            size += len(part) + 1
    if lines:
        flush(len(markdown.splitlines()))
    return chunks


def source_url(repository: str, commit: str, chunk: Chunk) -> str:
    return (
        f"https://github.com/{repository}/blob/{commit}/{quote(chunk.path)}"
        f"#L{chunk.line_start}-L{chunk.line_end}"
    )
