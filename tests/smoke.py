"""Opens DocDesk in Chrome and checks the main jobs. Needs: pip install playwright pypdf reportlab, and Chrome.
Set CHROME to the browser's path if it is not found."""
import io, json, os, pathlib, sys, tempfile
from playwright.sync_api import sync_playwright
from pypdf import PdfReader
from reportlab.pdfgen import canvas

URL = (pathlib.Path(__file__).resolve().parent.parent / "app/index.html").as_uri()
TMP = pathlib.Path(tempfile.mkdtemp())
bad = 0
def check(name, good, info=""):
    global bad
    print(("pass  " if good else "FAIL  ") + name, "" if good else info); bad += not good
text = lambda f: [p.extract_text() for p in PdfReader(f).pages]

with sync_playwright() as p:
    exe = os.environ.get("CHROME")
    b = p.chromium.launch(**({"executable_path": exe} if exe else {"channel": "chrome"}))
    pg = b.new_page(viewport={"width": 1360, "height": 900}); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    def ready(): pg.wait_for_function("+document.querySelector('#view').dataset.ready >= 1")
    def pdf(name, go_on=False):
        pg.wait_for_timeout(700)
        with pg.expect_download() as d:
            pg.click("#b-pdf")
            if go_on: pg.click("dialog .main")
        d.value.save_as(TMP / name); return TMP / name

    pg.goto(URL); pg.wait_for_selector(".sheets"); pg.goto(URL + "#doc-doc-example"); ready()
    t = text(pdf("offer.pdf")); check("offer letter fits one page with letterhead, blanks and footer", len(t) == 1 and all(x in t[0] for x in ["Example Company Ltd", "hello@example.com", "Alex Morgan", "Sample only", "Page 1 of 1"]), t)

    pg.evaluate("h => Store.put('docs', newDoc(Store.get('companies', 'co-example'), {id: 'doclong', title: 'Long', html: h}))", "".join(f"<h2>Section {i}</h2><p>{'Plain words here. ' * 25}</p>" for i in range(30)))
    pg.goto(URL + "#doc-doclong"); ready(); t = text(pdf("all.pdf")); check("letterhead on every page", len(t) > 2 and all("www.example.com" in x for x in t))
    pg.click("[data-set=header][data-val=first]"); t = text(pdf("first.pdf")); check("letterhead on the first page only", "www.example.com" in t[0] and not any("www.example.com" in x for x in t[1:]))
    pg.click("[data-set=paper][data-val=A4]"); check("A4 paper", [round(float(x)) for x in PdfReader(pdf("a4.pdf")).pages[0].mediabox[2:]] == [595, 842])

    pg.goto(URL + "#documents"); pg.click('[data-new="t-letter"]'); pg.wait_for_selector("#ed"); pg.click("#ed"); pg.keyboard.press("Control+a"); pg.keyboard.press("Delete")
    pg.evaluate("t => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('#ed').dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true})); }", "# Quote for {{client_name}}\n\n- Fast\n- Clear\n\n| Plan | Price |\n|---|---|\n| Full | ₹1,20,000 |")
    pg.wait_for_selector("#bl-client_name"); t = text(pdf("blank.pdf", True))[0]; check("an empty blank prints as a line", "____" in t and "client_name" not in t, t)
    pg.fill("#bl-client_name", "Asha Rao"); t = text(pdf("quote.pdf"))[0]; check("pasted text, table and rupee sign", "Quote for Asha Rao" in t and "₹1,20,000" in t, t)

    c = canvas.Canvas(str(TMP / "in.pdf"), pagesize=(612, 792))
    for i in range(3): c.drawString(72, 700, f"Original page {i + 1}"); c.showPage()
    c.save(); pg.goto(URL + "#documents")
    def upload(path):
        pg.goto(URL + "#documents"); pg.wait_for_selector("#h-up")
        with pg.expect_file_chooser() as f: pg.click("#h-up")
        f.value.set_files(str(path)); pg.wait_for_selector("#ff-ok")
    upload(TMP / "in.pdf"); pg.check("[value=pages]"); pg.click("#ff-ok"); pg.wait_for_selector("#crop canvas"); ready(); t = text(pdf("over.pdf")); check("letterhead on an uploaded PDF", len(t) == 3 and all("Example Company Ltd" in x and f"Original page {i + 1}" in x for i, x in enumerate(t)), t)

    upload(pathlib.Path(__file__).resolve().parent.parent / "examples/Offer details.txt"); pg.click("#ff-ok"); ready(); offer = pdf("made.pdf"); t = " ".join(text(offer))
    check("offer letter made from a text file", all(x in t for x in ["Alex Morgan", "US$110,000", "Friday, 15 January 2027", "Probation", "3 months", "plan new features"]), t)
    upload(offer); check("a finished PDF is offered as it is", pg.is_checked("[value=words]")); pg.click("#ff-ok"); ready(); t = pg.inner_text("#ed"); check("words of a PDF can be edited", "Offer of employment" in t and "Probation" in t, t)

    pg.goto(URL + "#letterhead-co-example"); pg.wait_for_selector("#stage [data-part=logo]"); at = lambda: pg.evaluate("JSON.stringify(Store.get('companies', 'co-example').layout)"); was = at()
    r = pg.locator("#stage [data-part=address]").bounding_box(); x, y = r["x"] + 20, r["y"] + 10; pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + 90, y + 40, steps=5); pg.mouse.up(); pg.wait_for_timeout(100); moved = at(); pg.click("#b-undo"); check("drag a part, then undo", moved != was and at() == was)
    b2 = json.loads(pg.evaluate("Store.backup()")); check("backup holds everything", len(b2["docs"]) == 6 and len(b2["companies"]) == 1 and "claude-key" not in json.dumps(b2))
    check("no errors on the page", not errors, errors); b.close()
sys.exit(1 if bad else 0)
