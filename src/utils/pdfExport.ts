import { jsPDF } from 'jspdf';
import { FlashcardItem, NoteChapter, NotePage } from '../types';

function cleanPdfText(input: string): string {
  return (input || '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[•●▪]/g, '-')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, ' ');
}

export function exportChapterNotesPdf(options: {
  note: NoteChapter;
  eli12: boolean;
  studentName: string;
  mindMapImageUrl?: string | null;
}) {
  const { note, eli12, studentName, mindMapImageUrl } = options;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 18;
  let y = 18;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 18;
    }
  };

  // Top Header Banner
  doc.setFillColor(109, 40, 217);
  doc.roundedRect(marginX, 12, contentWidth, 28, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  const titleLines = doc.splitTextToSize(cleanPdfText(note.title), contentWidth - 12);
  doc.text(titleLines.slice(0, 2), marginX + 6, 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const metaLine = cleanPdfText(
    `${note.grade} CBSE  |  ${note.subject}  |  ${note.chapterLabel}  |  Mode: ${
      eli12 ? "Explain Like I'm 12" : 'CBSE Board Academic'
    }`
  );
  doc.text(metaLine.slice(0, 105), marginX + 6, 31);
  doc.setFontSize(8.5);
  doc.text(
    cleanPdfText(`Prepared for ${studentName || 'Student'} • Mitron Chapter Revision Notes`),
    marginX + 6,
    36.5
  );

  y = 48;

  // Pages 1, 2, 3 Chapter Notes
  const pages: NotePage[] =
    note.pages && note.pages.length > 0
      ? note.pages
      : [{ title: note.title, eli12: note.eli12Summary, academic: note.academicSummary }];

  pages.forEach((pg, idx) => {
    if (idx > 0) {
      doc.addPage();
      y = 18;
    }

    // Section Banner
    doc.setFillColor(243, 238, 255);
    doc.roundedRect(marginX, y - 5, contentWidth, 10, 2, 2, 'F');
    doc.setTextColor(91, 33, 182);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(cleanPdfText(pg.title || `Page ${idx + 1}`), marginX + 3, y + 1.5);
    y += 11;

    const rawBody = eli12 ? pg.eli12 : pg.academic;
    const paragraphs = rawBody.split(/\n+/).map((p) => p.trim()).filter(Boolean);

    for (const para of paragraphs) {
      const isHeading = para.startsWith('#') || (para.startsWith('**') && para.endsWith('**') && para.length < 95);
      const isBullet = /^[-*•]\s+/.test(para);
      const cleaned = cleanPdfText(para.replace(/^[-*•]\s+/, isBullet ? '- ' : ''));

      if (isHeading) {
        ensureSpace(10);
        y += 2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(30, 27, 75);
        const lines = doc.splitTextToSize(cleaned, contentWidth);
        doc.text(lines, marginX, y);
        y += lines.length * 5.2 + 2;
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.8);
        doc.setTextColor(35, 35, 45);
        const indent = isBullet ? 3 : 0;
        const lines = doc.splitTextToSize(cleaned, contentWidth - indent);
        for (const line of lines) {
          ensureSpace(5.5);
          doc.text(line, marginX + indent, y);
          y += 4.9;
        }
        y += 2.2;
      }
    }
  });

  // Dedicated Section: ALL Important Formulas & Laws
  if (note.formulas && note.formulas.length > 0) {
    doc.addPage();
    y = 18;

    doc.setFillColor(14, 165, 233);
    doc.roundedRect(marginX, y - 5, contentWidth, 10, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Complete Formula & Key Laws Sheet (${note.formulas.length})`, marginX + 4, y + 1.5);
    y += 12;

    note.formulas.forEach((f, i) => {
      const eqLines = doc.splitTextToSize(cleanPdfText(f.equation), contentWidth - 10);
      const noteLines = f.notes ? doc.splitTextToSize(cleanPdfText(f.notes), contentWidth - 10) : [];
      const cardHeight = 10 + eqLines.length * 4.8 + (noteLines.length > 0 ? noteLines.length * 4.3 + 2 : 0);
      ensureSpace(cardHeight + 4);

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(216, 222, 233);
      doc.roundedRect(marginX, y - 4, contentWidth, cardHeight, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(91, 33, 182);
      doc.text(cleanPdfText(`${i + 1}. ${f.name}`), marginX + 4, y + 1);
      y += 6;

      doc.setFont('courier', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(eqLines, marginX + 4, y);
      y += eqLines.length * 4.8;

      if (noteLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        doc.text(noteLines, marginX + 4, y + 1);
        y += noteLines.length * 4.3 + 2;
      }
      y += 4;
    });
  }

  // Dedicated Section: Visual Mind Map Image + Branch Outline
  if (mindMapImageUrl || (note.mindMapBranches && note.mindMapBranches.length > 0)) {
    doc.addPage();
    y = 18;

    doc.setFillColor(16, 185, 129);
    doc.roundedRect(marginX, y - 5, contentWidth, 10, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(cleanPdfText(`Visual Chapter Mind Map: ${note.title}`).slice(0, 75), marginX + 4, y + 1.5);
    y += 12;

    if (mindMapImageUrl && mindMapImageUrl.startsWith('data:image/')) {
      try {
        const format = mindMapImageUrl.includes('image/jpeg') ? 'JPEG' : 'PNG';
        const imgW = contentWidth;
        const imgH = (contentWidth * 9) / 16;
        doc.addImage(mindMapImageUrl, format, marginX, y, imgW, imgH);
        y += imgH + 8;
      } catch {
        // Fallback silently to branch outline if image embedding fails
      }
    }

    if (note.mindMapBranches && note.mindMapBranches.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(30, 27, 75);
      doc.text('Mind Map Branch Breakdown:', marginX, y);
      y += 6;

      note.mindMapBranches.forEach((branch, idx) => {
        const lines = doc.splitTextToSize(cleanPdfText(`${idx + 1}. ${branch}`), contentWidth - 4);
        ensureSpace(lines.length * 5 + 3);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(35, 35, 45);
        doc.text(lines, marginX + 2, y);
        y += lines.length * 4.9 + 2;
      });
    }
  }

  // Dedicated Section: 10+ Active-Recall Flashcards
  const cards: FlashcardItem[] =
    note.flashcards && note.flashcards.length > 0
      ? note.flashcards
      : [{ question: note.flashcardQuestion, answer: note.flashcardAnswer }];

  if (cards.length > 0) {
    doc.addPage();
    y = 18;

    doc.setFillColor(219, 39, 119);
    doc.roundedRect(marginX, y - 5, contentWidth, 10, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Active-Recall Flashcards (${cards.length} Q&A Cards)`, marginX + 4, y + 1.5);
    y += 12;

    cards.forEach((fc, idx) => {
      const qLines = doc.splitTextToSize(cleanPdfText(`Q${idx + 1}: ${fc.question}`), contentWidth - 8);
      const aLines = doc.splitTextToSize(cleanPdfText(`Ans: ${fc.answer}`), contentWidth - 8);
      const boxH = qLines.length * 4.8 + aLines.length * 4.6 + 8;
      ensureSpace(boxH + 4);

      doc.setFillColor(252, 248, 255);
      doc.setDrawColor(229, 213, 250);
      doc.roundedRect(marginX, y - 4, contentWidth, boxH, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(88, 28, 135);
      doc.text(qLines, marginX + 4, y + 1);
      y += qLines.length * 4.8 + 1.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(35, 35, 45);
      doc.text(aLines, marginX + 4, y);
      y += aLines.length * 4.6 + 6;
    });
  }

  // Footer with Page Numbers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 135);
    doc.text(
      cleanPdfText(`Mitron • ${note.grade} ${note.subject} — ${note.title}`).slice(0, 75),
      marginX,
      pageHeight - 8
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }

  const safeFile = note.title
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 50);
  doc.save(`${safeFile || 'CBSE-Chapter'}-Revision-Notes.pdf`);
}
