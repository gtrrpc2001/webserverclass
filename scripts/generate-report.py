from html import escape
from pathlib import Path
import re
import sys

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.platypus import (
    LongTable,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "report.md"
OUTPUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist" / "책뜰_발표보고서.pdf"
FONT = "HYSMyeongJo-Medium"
pdfmetrics.registerFont(UnicodeCIDFont(FONT))

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(
    name="KoreanTitle", fontName=FONT, fontSize=22, leading=31,
    textColor=colors.HexColor("#302853"), alignment=TA_CENTER, spaceAfter=12,
))
styles.add(ParagraphStyle(
    name="KoreanHeading", fontName=FONT, fontSize=14, leading=21,
    textColor=colors.HexColor("#5947d2"), spaceBefore=13, spaceAfter=7,
))
styles.add(ParagraphStyle(
    name="KoreanBody", fontName=FONT, fontSize=9.5, leading=16,
    textColor=colors.HexColor("#34394a"), spaceAfter=6,
))
styles.add(ParagraphStyle(
    name="KoreanBullet", parent=styles["KoreanBody"], leftIndent=13, firstLineIndent=-9,
))
styles.add(ParagraphStyle(
    name="KoreanSmall", fontName=FONT, fontSize=8, leading=12,
    textColor=colors.HexColor("#34394a"),
))
styles.add(ParagraphStyle(
    name="KoreanCode", fontName="Courier", fontSize=7.5, leading=11,
    textColor=colors.HexColor("#34394a"), leftIndent=7, rightIndent=7,
    backColor=colors.HexColor("#f5f6fa"), borderPadding=6, spaceAfter=7,
))


def markup(text):
    value = escape(text, quote=False)
    value = re.sub(r"`([^`]+)`", r'<font name="Courier">\1</font>', value)
    value = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", value)
    return value.replace("  ", " ")


def page_footer(canvas, document):
    canvas.saveState()
    canvas.setFont(FONT, 8)
    canvas.setFillColor(colors.HexColor("#858a9b"))
    canvas.drawString(20 * mm, 12 * mm, "책뜰 | Node.js 도서 관리 시스템")
    canvas.drawRightString(A4[0] - 20 * mm, 12 * mm, str(document.page))
    canvas.restoreState()


def parse_report(text):
    lines = text.splitlines()
    story = []
    index = 0
    in_code = False
    code_lines = []

    while index < len(lines):
        line = lines[index]
        if line.startswith("```"):
            if in_code:
                story.append(Paragraph(escape("\n".join(code_lines)).replace("\n", "<br/>"), styles["KoreanCode"]))
                code_lines = []
                in_code = False
            else:
                in_code = True
            index += 1
            continue
        if in_code:
            code_lines.append(line)
            index += 1
            continue
        if not line.strip():
            index += 1
            continue
        if line.startswith("|") and index + 1 < len(lines) and re.match(r"^\|[\s|:-]+\|$", lines[index + 1]):
            table_rows = []
            while index < len(lines) and lines[index].startswith("|"):
                if index != index + 1:
                    cells = [cell.strip() for cell in lines[index].strip("|").split("|")]
                    if not all(re.fullmatch(r"[:\-\s]+", cell or "-") for cell in cells):
                        table_rows.append([Paragraph(markup(cell), styles["KoreanSmall"]) for cell in cells])
                index += 1
            col_count = len(table_rows[0])
            table = LongTable(
                table_rows, colWidths=[(A4[0] - 42 * mm) / col_count] * col_count,
                repeatRows=1, hAlign="LEFT",
            )
            table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f0eefc")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#5141b8")),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#e2e4ec")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]))
            story.extend([table, Spacer(1, 7)])
            continue
        if line.startswith("# "):
            story.extend([Spacer(1, 55), Paragraph(markup(line[2:]), styles["KoreanTitle"]), Spacer(1, 12)])
        elif line.startswith("## "):
            story.append(Paragraph(markup(line[3:]), styles["KoreanHeading"]))
        elif line.startswith("- "):
            story.append(Paragraph("• " + markup(line[2:]), styles["KoreanBullet"]))
        elif re.match(r"^\d+\. ", line):
            story.append(Paragraph(markup(line), styles["KoreanBullet"]))
        else:
            paragraph = [line.strip()]
            index += 1
            while index < len(lines) and lines[index].strip() and not lines[index].startswith(("# ", "## ", "- ", "|", "```")) and not re.match(r"^\d+\. ", lines[index]):
                paragraph.append(lines[index].strip())
                index += 1
            story.append(Paragraph(markup(" ".join(paragraph)), styles["KoreanBody"]))
            continue
        index += 1
    return story


OUTPUT.parent.mkdir(parents=True, exist_ok=True)
document = SimpleDocTemplate(
    str(OUTPUT), pagesize=A4,
    rightMargin=21 * mm, leftMargin=21 * mm, topMargin=20 * mm, bottomMargin=20 * mm,
    title="책뜰: Node.js 도서 관리 시스템",
    author="책뜰 프로젝트",
)
document.build(parse_report(SOURCE.read_text(encoding="utf-8")), onFirstPage=page_footer, onLaterPages=page_footer)
print(f"PDF 보고서 생성: {OUTPUT}")
