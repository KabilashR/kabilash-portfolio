import type { jsPDF } from "jspdf";

type RGB = [number, number, number];
interface TextOpts {
  size?: number;
  bold?: boolean;
  color?: RGB;
  indent?: number;
}

/**
 * Small flowing-layout helper over jsPDF: wraps text, paginates automatically and keeps
 * output as real text (searchable and ATS-parseable). jsPDF is loaded on demand.
 */
export class PdfWriter {
  private y: number;
  private readonly margin = 16;
  private readonly width: number;
  private readonly height: number;

  private constructor(private readonly doc: jsPDF) {
    this.width = doc.internal.pageSize.getWidth();
    this.height = doc.internal.pageSize.getHeight();
    this.y = this.margin;
  }

  static async create(title: string) {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    doc.setProperties({ title, creator: "Kabilash R Portfolio" });
    return new PdfWriter(doc);
  }

  get pdf() {
    return this.doc;
  }
  get contentWidth() {
    return this.width - this.margin * 2;
  }

  ensure(space: number) {
    if (this.y + space > this.height - this.margin) {
      this.doc.addPage();
      this.y = this.margin;
    }
  }

  space(mm: number) {
    this.y += mm;
  }

  /** Plain ASCII fallbacks: the built-in PDF fonts lack some Unicode glyphs. */
  private clean(s: string) {
    return s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, "...").replace(/[^\x20-\x7E\u00A0-\u00FF–—•]/g, "");
  }

  title(text: string, size = 20) {
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(size);
    this.doc.setTextColor(17, 17, 17);
    this.ensure(size * 0.5);
    this.doc.text(this.clean(text), this.margin, this.y + size * 0.3);
    this.y += size * 0.45;
  }

  heading(text: string) {
    this.ensure(14);
    this.y += 4;
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(10.5);
    this.doc.setTextColor(120, 96, 50);
    this.doc.text(text.toUpperCase(), this.margin, this.y);
    this.y += 1.6;
    this.doc.setDrawColor(200, 200, 200);
    this.doc.setLineWidth(0.25);
    this.doc.line(this.margin, this.y, this.width - this.margin, this.y);
    this.y += 4.6;
  }

  text(text: string, { size = 10, bold = false, color = [34, 34, 34], indent = 0 }: TextOpts = {}) {
    this.doc.setFont("helvetica", bold ? "bold" : "normal");
    this.doc.setFontSize(size);
    this.doc.setTextColor(...color);
    const lines = this.doc.splitTextToSize(this.clean(text), this.contentWidth - indent) as string[];
    const lh = size * 0.43;
    for (const line of lines) {
      this.ensure(lh);
      this.doc.text(line, this.margin + indent, this.y);
      this.y += lh;
    }
    this.y += 1;
  }

  bullet(text: string, opts: TextOpts = {}) {
    this.ensure(5);
    this.doc.setFont("helvetica", "normal");
    this.doc.setFontSize(opts.size ?? 10);
    this.doc.setTextColor(120, 96, 50);
    this.doc.text("•", this.margin + 1, this.y);
    this.text(text, { ...opts, indent: 5 });
    this.y -= 0.6;
  }

  labelled(label: string, value: string) {
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(10);
    this.doc.setTextColor(17, 17, 17);
    this.ensure(5);
    this.doc.text(this.clean(label), this.margin, this.y);
    const before = this.y;
    this.text(value, { indent: 34 });
    if (this.y === before) this.y += 4.3;
  }

  twoColumn(left: string, right: string) {
    this.ensure(6);
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(10.5);
    this.doc.setTextColor(17, 17, 17);
    this.doc.text(this.clean(left), this.margin, this.y);
    this.doc.setFont("helvetica", "normal");
    this.doc.setTextColor(90, 90, 90);
    this.doc.text(this.clean(right), this.width - this.margin, this.y, { align: "right" });
    this.y += 4.8;
  }

  rule() {
    this.y += 1;
    this.doc.setDrawColor(201, 169, 107);
    this.doc.setLineWidth(0.4);
    this.doc.line(this.margin, this.y, this.width - this.margin, this.y);
    this.y += 4;
  }

  /** Horizontal meter bar for scores (0-100). */
  meter(label: string, value: number, note?: string) {
    this.ensure(10);
    this.doc.setFont("helvetica", "normal");
    this.doc.setFontSize(9.5);
    this.doc.setTextColor(34, 34, 34);
    this.doc.text(this.clean(label), this.margin, this.y);
    this.doc.text(`${Math.round(value)}/100${note ? `  ${note}` : ""}`, this.width - this.margin, this.y, { align: "right" });
    this.y += 2;
    const w = this.contentWidth;
    this.doc.setFillColor(230, 230, 230);
    this.doc.roundedRect(this.margin, this.y, w, 2.2, 1, 1, "F");
    this.doc.setFillColor(61, 139, 255);
    this.doc.roundedRect(this.margin, this.y, Math.max(2, (w * Math.max(0, Math.min(100, value))) / 100), 2.2, 1, 1, "F");
    this.y += 6.5;
  }

  footer(text: string) {
    const pages = this.doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      this.doc.setPage(i);
      this.doc.setFont("helvetica", "normal");
      this.doc.setFontSize(8);
      this.doc.setTextColor(130, 130, 130);
      this.doc.text(`${this.clean(text)}   ·   Page ${i} of ${pages}`, this.width / 2, this.height - 8, { align: "center" });
    }
  }

  save(fileName: string) {
    this.doc.save(fileName);
  }
}
