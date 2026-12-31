import { jsPDF } from 'jspdf';
import type { ResearchProject } from '../types/research';

export interface PdfExportOptions {
  authorName: string;
  institution: string;
  includeTitlePage: boolean;
  includeVerificationAppendix: boolean;
}

export function generateResearchPaperPdf(
  project: ResearchProject,
  options: PdfExportOptions
): void {
  const paper = project.paper;
  if (!paper) {
    throw new Error('No manuscript available to export.');
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 22;
  const marginTop = 24;
  const marginBottom = 22;
  const contentWidth = pageWidth - marginX * 2;
  let cursorY = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > pageHeight - marginBottom) {
      doc.addPage();
      cursorY = marginTop;
    }
  };

  const writeWrappedParagraph = (
    text: string,
    fontSize = 10.5,
    lineHeight = 5.4,
    fontStyle: 'normal' | 'bold' | 'italic' = 'normal',
    color: [number, number, number] = [30, 41, 59]
  ) => {
    const clean = (text || '').trim();
    if (!clean) return;
    doc.setFont('times', fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);

    const paragraphs = clean.split(/\n{2,}/);
    for (const para of paragraphs) {
      for (const paragraphLine of para.split('\n')) {
        const lines = doc.splitTextToSize(paragraphLine.trim(), contentWidth);
        for (const line of lines) {
          ensureSpace(lineHeight + 1);
          doc.text(line, marginX, cursorY);
          cursorY += lineHeight;
        }
      }
      cursorY += 2.8;
    }
  };

  const writeSectionHeading = (title: string) => {
    ensureSpace(16);
    cursorY += 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, marginX, cursorY);
    cursorY += 2.5;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
    cursorY += 6;
  };

  // --- Title Page ---
  if (options.includeTitlePage) {
    doc.setDrawColor(30, 64, 175);
    doc.setLineWidth(0.8);
    doc.line(marginX, 34, pageWidth - marginX, 34);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 64, 175);
    doc.text(
      `${project.domain.toUpperCase()}  ·  ${project.citationStyle} CITATION FORMAT`,
      marginX,
      42
    );

    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(paper.title, contentWidth);
    let ty = 66;
    for (const line of titleLines) {
      doc.text(line, marginX, ty);
      ty += 9.5;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11.5);
    doc.setTextColor(51, 65, 85);
    const authorY = ty + 14;
    doc.text(options.authorName || 'Principal Researcher', marginX, authorY);
    if (options.institution) {
      doc.setFontSize(10.5);
      doc.setTextColor(100, 116, 139);
      doc.text(options.institution, marginX, authorY + 6.5);
    }

    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Prepared: ${new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })}`,
      marginX,
      authorY + 18
    );

    const approvalLine = project.userApproved
      ? 'Status: Researcher Approved Final Manuscript'
      : 'Status: Working Draft (Pending Researcher Final Approval)';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(
      project.userApproved ? 22 : 180,
      project.userApproved ? 101 : 83,
      project.userApproved ? 52 : 9
    );
    doc.text(approvalLine, marginX, pageHeight - 48);

    doc.addPage();
    cursorY = marginTop;
  } else {
    doc.setFont('times', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(paper.title, contentWidth);
    for (const line of titleLines) {
      doc.text(line, marginX, cursorY);
      cursorY += 7.5;
    }
    cursorY += 3;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${options.authorName || 'Researcher'}${options.institution ? ` — ${options.institution}` : ''}`,
      marginX,
      cursorY
    );
    cursorY += 10;
  }

  // --- Abstract & Keywords ---
  writeSectionHeading('1. Abstract');
  writeWrappedParagraph(paper.abstract, 10.5, 5.2);
  if (paper.keywords?.length) {
    writeSectionHeading('2. Keywords');
    writeWrappedParagraph(
      paper.keywords.join(', '),
      9.5,
      4.8,
      'italic',
      [71, 85, 105]
    );
  }

  // --- Core Sections ---
  writeSectionHeading('3. Introduction');
  writeWrappedParagraph(paper.introduction);

  writeSectionHeading('4. Literature Review / Related Work');
  writeWrappedParagraph(paper.literatureReview);

  writeSectionHeading('5. Problem Statement and Research Gap');
  writeWrappedParagraph(paper.researchGap);

  writeSectionHeading('6. Research Objectives and Questions');
  writeWrappedParagraph(paper.researchQuestions);

  const methodHeading =
    paper.methodologyType === 'actual'
      ? '7. Methodology (Actual Study Protocol)'
      : '7. Proposed Methodology';
  writeSectionHeading(methodHeading);
  writeWrappedParagraph(paper.methodology);

  writeSectionHeading('8. Results');
  writeWrappedParagraph(paper.results);

  writeSectionHeading('9. Discussion');
  writeWrappedParagraph(paper.discussion);

  writeSectionHeading('10. Conclusion and Future Scope');
  writeWrappedParagraph(paper.conclusion);

  // --- References ---
  writeSectionHeading('11. References');
  if (paper.references?.length) {
    for (const ref of paper.references) {
      const statusTag = ref.doi
        ? ref.doiVerified
          ? ' [Crossref Verified]'
          : ' [DOI Unverified]'
        : '';
      writeWrappedParagraph(
        `${ref.formattedCitation}${statusTag}`,
        9.5,
        4.6,
        'normal',
        [30, 41, 59]
      );
    }
  } else {
    writeWrappedParagraph('No verified references attached.', 9.5, 4.6, 'italic');
  }

  // --- Optional Verification Appendix ---
  if (options.includeVerificationAppendix && project.verificationReport) {
    const rep = project.verificationReport;
    writeSectionHeading('Appendix: Source Verification Summary');
    writeWrappedParagraph(
      `Verification Status: ${rep.overallStatus.toUpperCase()} | Crossref DOIs Verified: ${rep.doiVerifiedCount}/${rep.doiCheckedCount} | Unsupported Claims Flagged: ${rep.unsupportedClaims.length} | Citation Mismatches: ${rep.citationMismatches.length}`,
      9.5,
      4.8,
      'bold',
      [51, 65, 85]
    );
    writeWrappedParagraph(rep.summary, 9.5, 4.6);
  }

  // --- Running Header & Page Numbers ---
  const totalPages = doc.getNumberOfPages();
  const shortTitle =
    paper.title.length > 68 ? `${paper.title.slice(0, 65)}...` : paper.title;

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (p > 1 || !options.includeTitlePage) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(shortTitle, marginX, 13);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(marginX, 15.5, pageWidth - marginX, 15.5);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 11,
      { align: 'right' }
    );
    if (!project.userApproved) {
      doc.text(
        'DRAFT — UNAPPROVED',
        marginX,
        pageHeight - 11
      );
    }
  }

  const safeSlug = paper.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  doc.save(`${safeSlug || 'research-paper'}.pdf`);
}
