"""Charity Commission guidance: fetch from the GOV.UK Content API, split into
citable sections, check the result. Needs Python 3.10+ and no packages.

    python3 data/ingest_guidance.py fetch   # GOV.UK -> data/raw/, all pages or none
    python3 data/ingest_guidance.py build   # data/raw/ -> data/guidance.json, offline
    python3 data/ingest_guidance.py check   # fail if the committed data is not sound
    python3 data/ingest_guidance.py refresh # fetch, build, check, then print what changed

sources.json lists the pages and the parts of each that are kept. README.md says why. raw/ keeps what GOV.UK returned, so the split can be
repeated and its history read in git. annotations.json holds our notes on single
sections. Each note carries the hash of the text it was written for, so check fails
when GOV.UK changes that text and a person has to read the note again.

The section ids, and the rule that an h4 with an id starts a section, come from
trustee-guide by Mark Simpkins (https://github.com/geocontrol/trustee-guide,
trustee_guide/ingest.py), MIT licence, see ../THIRD-PARTY-NOTICES.md. The ids are
kept so that old citations still resolve.
"""

import argparse
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin

DATA = Path(__file__).resolve().parent
SITE = "https://www.gov.uk/"
API = SITE + "api/content/"
LICENCE = "Contains public sector information licensed under the Open Government Licence v3.0."

# The Commission's own definition, in the two wordings its guides use (CC3 and CC9).
# Without it, "must" on a page is ordinary English and does not prove a legal duty.
DEFINES_MUST = re.compile(
    r"[‘'\"]must[’'\"] (?:means something is|is used where there is) a (?:specific )?legal or regulatory requirement", re.I)
DEFINES_SHOULD = re.compile(
    r"[‘'\"]should[’'\"] (?:means something is|is used for minimum) good practice", re.I)


# --- HTML to blocks -----------------------------------------------------------

VOID = {"br", "hr", "img", "input", "link", "meta", "source", "wbr", "col"}
SKIP = {"script", "style", "nav", "svg", "button", "form", "template"}
BLOCK = {
    "p", "div", "section", "article", "ul", "ol", "li", "table", "dl", "dt", "dd", "blockquote",
    "figure", "figcaption", "details", "summary", "h1", "h2", "h3", "h4", "h5", "h6", "aside", "address",
}


class Node:
    def __init__(self, tag, attrs=None):
        self.tag, self.attrs, self.children = tag, attrs or {}, []


class TreeBuilder(HTMLParser):
    """A small tree, because lists inside lists and table cells need their context."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root")
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        if tag == "p" and self.stack[-1].tag == "p":
            self.stack.pop()
        node = Node(tag, dict(attrs))
        self.stack[-1].children.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Node(tag, dict(attrs)))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def parse(html: str) -> Node:
    builder = TreeBuilder()
    builder.feed(html)
    builder.close()
    return builder.root


def clean(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub("[\u200b\u200c\u200d\ufeff\u00ad]", "", text)).strip()


def inline(node, stop=frozenset()) -> str:
    """Text of a node, leaving out any child whose tag is in `stop`."""
    if isinstance(node, str):
        return node
    if node.tag in SKIP:
        return ""
    if node.tag == "br":
        return " "
    joined = "".join(inline(c, stop) for c in node.children if isinstance(c, str) or c.tag not in stop)
    return f" {joined} " if node.tag in BLOCK else joined


def anchors(node, stop=frozenset()):
    if isinstance(node, str) or node.tag in SKIP:
        return
    if node.tag == "a" and node.attrs.get("href"):
        yield {"text": clean(inline(node)), "url": node.attrs["href"]}
    for child in node.children:
        if isinstance(child, str) or child.tag not in stop:
            yield from anchors(child, stop)


LISTS = frozenset({"ul", "ol"})


def list_items(node) -> list[dict]:
    """One entry per list item. An item inside another item repeats its parent's words,
    because on its own ("housing or accommodation") it would lose its meaning."""
    out = []
    for li in (c for c in node.children if not isinstance(c, str) and c.tag == "li"):
        text = clean(inline(li, LISTS))
        nested = [entry for sub in find(li, LISTS) for entry in list_items(sub)]
        if text and not nested:
            out.append({"kind": "item", "text": text, "links": list(anchors(li))})
        for entry in nested:
            joined = f"{text.rstrip(':')}: {entry['text']}" if text else entry["text"]
            out.append({"kind": "item", "text": joined, "links": entry["links"]})
    return out


def find(node, tags) -> list[Node]:
    """The nearest descendants with one of these tags."""
    out = []
    for child in node.children:
        if isinstance(child, str) or child.tag in SKIP:
            continue
        out.extend([child] if child.tag in tags else find(child, tags))
    return out


def cell_text(cell) -> str:
    """Several paragraphs or list items in one cell stay apart."""
    parts = find(cell, {"p", "li"})
    return "; ".join(t for t in (clean(inline(p)) for p in parts) if t) if len(parts) > 1 else clean(inline(cell))


def table_block(node) -> dict | None:
    rows = [[cell_text(c) for c in find(tr, {"td", "th"})] for tr in find(node, {"tr"})]
    rows = [r for r in rows if any(r)]
    if not rows:
        return None
    first = find(node, {"tr"})[0]
    has_head = bool(find(node, {"thead"})) or all(c.tag == "th" for c in find(first, {"td", "th"}))
    headers, body = (rows[0], rows[1:]) if has_head else ([], rows)
    return {"kind": "table", "headers": headers, "rows": body, "links": list(anchors(node))}


def table_lines(table: dict) -> list[str]:
    """A table as list items: "- Trust. Incorporated (legal personality): No. …"."""
    headers, out = table["headers"], []
    for row in table["rows"]:
        if len(headers) == len(row) and len(row) > 2:
            cells = [row[0]] + [f"{h}: {c}" if h else c for h, c in zip(headers[1:], row[1:]) if c]
            out.append("- " + ". ".join(c.rstrip(".") for c in cells))
        else:
            out.append("- " + ": ".join(c for c in row if c))
    if headers and len(headers) == 2 and all(headers):
        out.insert(0, f"**{headers[0]}: {headers[1]}**")
    return out


def blocks(node):
    loose = []

    def flush():
        text = clean("".join(inline(n) for n in loose))
        links = [a for n in loose for a in anchors(n)]
        loose.clear()
        return [{"kind": "line", "text": text, "links": links}] if text else []

    for child in node.children:
        if isinstance(child, str) or child.tag not in BLOCK:
            if isinstance(child, str) or child.tag not in SKIP:
                loose.append(child)
            continue
        yield from flush()
        if re.fullmatch(r"h[2-6]", child.tag):
            text = clean(inline(child))
            level, anchor = int(child.tag[1]), child.attrs.get("id", "")
            if text and (level <= 3 or (level == 4 and anchor)):
                yield {"kind": "heading", "level": level, "anchor": anchor, "text": text}
            elif text:
                yield {"kind": "line", "text": f"**{text}**", "links": []}
        elif child.tag in LISTS:
            yield from list_items(child)
        elif child.tag == "table":
            table = table_block(child)
            if table:
                yield table
        elif find(child, BLOCK):
            yield from blocks(child)
        else:
            text = clean(inline(child))
            if text:
                yield {"kind": "line", "text": text, "links": list(anchors(child))}
    yield from flush()


# --- blocks to sections -------------------------------------------------------

POINTER = re.compile(r"^(find out more|read more|more information|further information|see also)( about| on)?:?$", re.I)


def is_only_a_link(block: dict) -> bool:
    text = block["text"].rstrip(".:").lower()
    return len(block["links"]) == 1 and block["links"][0]["text"].rstrip(".:").lower() == text


def drop_pointers(section_blocks: list[dict]) -> list[dict]:
    """Take out lines that are only a link ("Read more about X", "Making decisions video").
    Without its link such a line tells the reader nothing. The links are kept beside the text."""
    out, after_pointer = [], False
    for block in section_blocks:
        if block["kind"] == "line" and POINTER.match(block["text"]):
            after_pointer = True
            continue
        if block["kind"] in ("line", "item") and is_only_a_link(block):
            if block["kind"] == "line" or after_pointer:
                continue
        else:
            after_pointer = False
        out.append(block)
    return out


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def split_document(key: str, raw: dict) -> list[dict]:
    page = urljoin(SITE, raw["base_path"])
    groups = [({"level": 1, "text": "Introduction", "anchor": ""}, [])]
    for block in blocks(parse(raw["body"])):
        if block["kind"] == "heading":
            groups.append((block, []))
        else:
            groups[-1][1].append(block)

    out, parent, used = [], None, set()
    for head, content in groups:
        if head["level"] == 2:
            parent = head["text"]
        kept = drop_pointers(content)
        lines, tables = [], []
        for block in kept:
            if block["kind"] == "table":
                lines += table_lines(block)
                tables.append({"headers": block["headers"], "rows": block["rows"]})
            else:
                lines.append(f"- {block['text']}" if block["kind"] == "item" else block["text"])
        links = unique_links((link for block in content for link in block["links"]), page)
        if not lines and not links:
            continue
        anchor = head["anchor"] or ("" if head["level"] == 1 else slugify(head["text"]))
        base = sid = f"{key}#{anchor or 'intro'}"
        n = 2
        while sid in used:  # GOV.UK occasionally repeats an anchor
            sid, n = f"{base}-{n}", n + 1
        used.add(sid)
        if not lines:
            continue  # the heading holds nothing but links
        text = "\n".join(lines)
        under = parent if head["level"] > 2 else None
        section = {
            "id": sid,
            "source": key,
            "heading": head["text"],
            "parent": under,
            # headings such as "Action" only make sense with their parent
            "title": f"{under} › {head['text']}" if under else head["text"],
            "url": f"{page}#{anchor}" if anchor else page,
            "text": text,
            "sha256": sha256(text),
        }
        if links:
            section["links"] = links
        if tables:
            section["tables"] = tables
        out.append(section)
    return out


def keep_only(source: dict, sections: list[dict]) -> list[dict]:
    """Long guides answer few of a small board's questions, so sources.json names the parts to keep."""
    if "keep" not in source:
        return sections
    wanted = {f"{source['key']}#{anchor}" for anchor in source["keep"]}
    if missing := wanted - {s["id"] for s in sections}:
        raise RuntimeError("GOV.UK no longer has " + ", ".join(sorted(missing)) + ". Choose again in sources.json")
    return [s for s in sections if s["id"] in wanted]


def unique_links(links, page: str) -> list[dict]:
    out, seen = [], set()
    for link in links:
        url = urljoin(page, link["url"])
        if link["url"].startswith("#") or not url.startswith("http") or url in seen or not link["text"]:
            continue
        seen.add(url)
        out.append({"text": link["text"], "url": url})
    return out


def mark_repeats(sections: list[dict]) -> None:
    """Say when most of a section's lines were already printed in an earlier one, so that
    search can show the text once. CC3a and CC3's own summary repeat much of CC3."""
    first: dict[str, str] = {}
    for section in sections:
        lines = [l for l in section["text"].split("\n") if len(l.split()) > 5]
        owners = [first[l] for l in lines if l in first]
        if lines and len(owners) / len(lines) >= 0.6:
            section["repeats"] = max(sorted(set(owners)), key=owners.count)
        for line in lines:
            first.setdefault(line, section["id"])


# --- fetch, build, check ------------------------------------------------------

def read(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(path)


def get(path: str, attempts: int = 3) -> dict:
    request = urllib.request.Request(
        API + path, headers={"User-Agent": "charity-toolkits-guidance-ingest/0.2", "Accept": "application/json"}
    )
    for i in range(attempts):
        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                return json.load(response)
        except (urllib.error.URLError, TimeoutError) as error:
            client_error = isinstance(error, urllib.error.HTTPError) and error.code < 500
            if client_error or i == attempts - 1:
                raise RuntimeError(f"{path}: {error}") from error
            time.sleep(1.5 * (i + 1))
    raise AssertionError("unreachable")


def trim(source: dict, page: dict) -> dict:
    """Keep the fields we use. A page that moved, closed or was withdrawn stops the run."""
    details = page.get("details") or {}
    where = f"{source['key']} ({source['path']})"
    if page.get("withdrawn_notice"):
        raise RuntimeError(f"{where}: GOV.UK has withdrawn this page")
    if page.get("base_path", "").strip("/") != source["path"].strip("/"):
        raise RuntimeError(f"{where}: GOV.UK answered with {page.get('base_path')} ({page.get('document_type')})")
    if not details.get("body"):
        raise RuntimeError(f"{where}: no body, document type {page.get('document_type')}")
    return {
        "key": source["key"],
        "content_id": page.get("content_id"),
        "base_path": page["base_path"],
        "title": page["title"],
        "document_type": page.get("document_type"),
        "first_published_at": page.get("first_published_at"),
        "public_updated_at": page.get("public_updated_at"),
        "updated_at": page.get("updated_at"),
        "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "change_history": details.get("change_history") or [],
        "body": details["body"],
    }


def fetch() -> None:
    pages, errors = [], []
    for source in read(DATA / "sources.json")["guidance"]:
        try:
            pages.append(trim(source, get(source["path"])))
        except RuntimeError as error:
            errors.append(str(error))
    if errors:
        raise RuntimeError("Nothing was saved:\n  " + "\n  ".join(errors))
    for page in pages:
        write(DATA / "raw" / f"{page['key']}.json", page)


def build(data: Path = DATA) -> dict:
    sources, sections = [], []
    for source in read(data / "sources.json")["guidance"]:
        raw = read(data / "raw" / f"{source['key']}.json")
        split = split_document(source["key"], raw)
        mark_dead_references(split)
        split = keep_only(source, split)
        sections += split
        plain = clean(inline(parse(raw["body"])))
        sources.append({
            "key": source["key"],
            "title": clean(raw["title"]),
            "url": urljoin(SITE, raw["base_path"]),
            "public_updated_at": raw["public_updated_at"],
            "fetched_at": raw["fetched_at"],
            "defines_must_should": bool(DEFINES_MUST.search(plain) and DEFINES_SHOULD.search(plain)),
        })
    mark_repeats(sections)
    notes = read(data / "annotations.json")
    for section in sections:
        found = [{k: v for k, v in n.items() if k in ("note", "basis_url", "checked_on")}
                 for n in notes if n["section"] == section["id"]]
        if found:
            section["notes"] = found
    return {
        "fetched_at": min(s["fetched_at"] for s in sources),
        "licence": LICENCE,
        "jurisdiction": "England and Wales",
        "sources": sources,
        "sections": sections,
    }


def mark_dead_references(sections: list[dict]) -> None:
    """Record mentions of "section 3.2.1" where the page has no such number. Whole numbers
    from 100 up are left alone, because they are sections of an Act."""
    numbers = {m[1] for s in sections for h in (s["heading"], s["parent"] or "")
               if (m := re.match(r"(\d+(?:\.\d+)*)\.?\s", h))}
    if not numbers:
        return
    for section in sections:
        cited = re.findall(r"\bsection (\d+(?:\.\d+)*)", section["text"])
        dead = sorted({c for c in cited if c not in numbers and not re.fullmatch(r"\d{3,}", c)})
        if dead:
            section["dead_references"] = dead


def question_problems(corpus: dict, questions: list[dict]) -> list[str]:
    """Every answer in questions.json must still be on the page."""
    texts = {s["id"]: s["text"] for s in corpus["sections"]}
    return [f"questions.json, {q['question']}: {a['section']} no longer says \"{a['quote']}\""
            for q in questions for a in q["answers"] if a["quote"] not in texts.get(a["section"], "")]


def problems(corpus: dict, notes: list[dict], max_age_days: int | None = None) -> list[str]:
    out, by_id = [], {}
    for s in corpus["sections"]:
        where = s["id"]
        if where in by_id:
            out.append(f"{where}: used twice")
        by_id[where] = s
        if not s["text"].strip():
            out.append(f"{where}: no text")
        if re.search(r"<\w+[^>]*>|&[a-z]+;|\s{2,}(?!\n)| $", s["text"].replace("\n", "¶")):
            out.append(f"{where}: left-over markup or spacing")
        if not s["url"].startswith(SITE):
            out.append(f"{where}: {s['url']} is not on GOV.UK")
        if s["sha256"] != sha256(s["text"]):
            out.append(f"{where}: the text was edited by hand")
    noted = {(n["section"], n.get("dead_reference")) for n in notes}
    out += [f"{where}: points to section {number}, which the page does not have. Add a note"
            for where, s in by_id.items() for number in s.get("dead_references", []) if (where, number) not in noted]
    for n in notes:
        section = by_id.get(n["section"])
        if section is None:
            out.append(f"note on {n['section']}: no such section")
        elif section["sha256"] != n["text_sha256"]:
            out.append(f"note on {n['section']}: GOV.UK changed the text. Read the note again")
    if max_age_days is not None:
        limit = datetime.now(timezone.utc) - timedelta(days=max_age_days)
        out += [f"{s['key']}: last fetched {s['fetched_at'][:10]}, over {max_age_days} days ago"
                for s in corpus["sources"] if datetime.fromisoformat(s["fetched_at"]) < limit]
    return out


def changes(old: dict, new: dict) -> list[str]:
    """What a refresh did, for a person to read. "undated" marks text that GOV.UK changed
    without moving the page's public date, which is why the date alone proves nothing."""
    before, after = ({s["id"]: s for s in c["sections"]} for c in (old, new))
    dates_old, dates_new = ({s["key"]: s["public_updated_at"] for s in c["sources"]} for c in (old, new))
    out = [f"added    {i}" for i in after if i not in before]
    out += [f"removed  {i}" for i in before if i not in after]
    for i in after:
        if i in before and before[i]["text"] != after[i]["text"]:
            key = after[i]["source"]
            undated = " (undated)" if dates_old.get(key) == dates_new.get(key) else ""
            out.append(f"changed  {i}{undated}")
    return out


def everything_wrong(corpus: dict, max_age_days: int | None = None) -> list[str]:
    return problems(corpus, read(DATA / "annotations.json"), max_age_days) + question_problems(
        corpus, read(DATA / "questions.json"))


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("command", choices=["fetch", "build", "check", "refresh"])
    parser.add_argument("--max-age", type=int, help="with check: fail if a page was fetched more than this many days ago")
    args = parser.parse_args(argv)
    target = DATA / "guidance.json"
    try:
        if args.command in ("fetch", "refresh"):
            fetch()
        if args.command == "fetch":
            return 0
        corpus = build()
        if args.command == "check":
            found = everything_wrong(corpus, args.max_age)
            if corpus != read(target):
                found.append("guidance.json is not what build makes from raw/. Run build")
        else:
            old = read(target) if target.exists() else {"sources": [], "sections": []}
            write(target, corpus)
            print("\n".join(changes(old, corpus)) or "No text changed.")
            found = everything_wrong(corpus)
    except (RuntimeError, FileNotFoundError) as error:
        print(error, file=sys.stderr)
        return 1
    print(f"{len(corpus['sources'])} pages, {len(corpus['sections'])} sections, "
          f"{sum(len(s['text'].split()) for s in corpus['sections'])} words", file=sys.stderr)
    if found:
        print("\n".join(found), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
