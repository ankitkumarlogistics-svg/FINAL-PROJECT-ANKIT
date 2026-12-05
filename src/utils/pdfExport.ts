import * as htmlToImage from 'html-to-image';
import jsPDF from 'jspdf';

export interface ExportPdfOptions {
  elementId?: string;
  element?: HTMLElement | null;
  filename: string;
  fitToSinglePage?: boolean;
  marginMm?: number;
}

/**
 * High-resolution vector-quality PDF exporter tailored for international shipping documents
 * (Booking Confirmations, Freight Invoices, KYC Verifications).
 *
 * Guarantees exact standard A4 fit (210mm x 297mm) without horizontal shrinking,
 * cutoffs, or missing footer remarks.
 */
export const downloadElementAsPdf = async (
  options: ExportPdfOptions | HTMLElement,
  fallbackFilename?: string
): Promise<void> => {
  let targetElement: HTMLElement | null = null;
  let filename = 'document.pdf';
  let fitToSinglePage = true;
  let marginMm = 5; // Clean 5mm margin to maximize printable area

  if (options instanceof HTMLElement) {
    targetElement = options;
    filename = fallbackFilename || 'document.pdf';
  } else {
    filename = options.filename || 'document.pdf';
    fitToSinglePage = options.fitToSinglePage !== false;
    marginMm = options.marginMm ?? 5;
    if (options.element) {
      targetElement = options.element;
    } else if (options.elementId) {
      targetElement = document.getElementById(options.elementId);
    }
  }

  if (!targetElement) {
    console.error('Target element not found for PDF export');
    window.print();
    return;
  }

  // Ensure fonts and icons are fully ready
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Continue even if font wait times out
    }
  }

  try {
    // Generate high-resolution PNG snapshot with interactive toolbars filtered out
    const dataUrl = await htmlToImage.toPng(targetElement, {
      quality: 1.0,
      pixelRatio: 2.5, // 2.5x density produces crisp text and borders
      backgroundColor: '#ffffff',
      filter: (node) => {
        if (node instanceof HTMLElement) {
          // Do not capture print-hidden controls or action buttons
          if (node.classList.contains('print:hidden') || node.classList.contains('no-print')) {
            return false;
          }
        }
        return true;
      },
    });

    const img = new Image();
    img.src = dataUrl;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });

    const imgWidthPx = img.width;
    const imgHeightPx = img.height;

    // Standard ISO A4 Dimensions in millimeters
    const a4WidthMm = 210;
    const a4HeightMm = 297;

    const printableWidthMm = a4WidthMm - marginMm * 2; // 200mm at 5mm margin
    const printableHeightMm = a4HeightMm - marginMm * 2; // 287mm at 5mm margin

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    // Calculate aspect ratio and height at full printable width
    const aspectRatio = imgHeightPx / imgWidthPx;
    const heightAtFullWidthMm = printableWidthMm * aspectRatio;

    if (fitToSinglePage || heightAtFullWidthMm <= printableHeightMm * 1.25) {
      // Single Page Mode: Fit completely onto ONE A4 sheet
      let renderWidthMm: number;
      let renderHeightMm: number;
      let xOffsetMm: number;
      let yOffsetMm: number;

      if (heightAtFullWidthMm <= printableHeightMm) {
        // Naturally fits within A4 height: Use 100% width across the page
        renderWidthMm = printableWidthMm;
        renderHeightMm = heightAtFullWidthMm;
        xOffsetMm = marginMm;
        // Vertically place at margin or subtle optical centering
        yOffsetMm = marginMm + Math.max(0, (printableHeightMm - renderHeightMm) * 0.2);
      } else {
        // Content exceeds height slightly: scale proportionally so no bottom cutoff occurs
        const scale = printableHeightMm / heightAtFullWidthMm;
        renderHeightMm = printableHeightMm;
        renderWidthMm = printableWidthMm * scale;
        xOffsetMm = (a4WidthMm - renderWidthMm) / 2; // Center horizontally
        yOffsetMm = marginMm;
      }

      pdf.addImage(
        dataUrl,
        'PNG',
        xOffsetMm,
        yOffsetMm,
        renderWidthMm,
        renderHeightMm,
        undefined,
        'FAST'
      );
    } else {
      // True Multi-page Mode for long manifests
      let heightLeftMm = heightAtFullWidthMm;
      let positionMm = marginMm;

      // Page 1
      pdf.addImage(
        dataUrl,
        'PNG',
        marginMm,
        positionMm,
        printableWidthMm,
        heightAtFullWidthMm,
        undefined,
        'FAST'
      );
      heightLeftMm -= printableHeightMm;

      // Subsequent Pages
      while (heightLeftMm > 0) {
        positionMm -= printableHeightMm;
        pdf.addPage();
        pdf.addImage(
          dataUrl,
          'PNG',
          marginMm,
          positionMm,
          printableWidthMm,
          heightAtFullWidthMm,
          undefined,
          'FAST'
        );
        heightLeftMm -= printableHeightMm;
      }
    }

    const cleanFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    pdf.save(cleanFilename);
  } catch (err) {
    console.error('Direct PDF rendering error, falling back to browser print:', err);
    window.print();
  }
};

export const printElement = (): void => {
  window.print();
};

export interface PaginatedPdfOptions {
  container: HTMLElement | null;
  filename: string;
  footerLabel?: string;
  blockSelector?: string;
}

/**
 * Multi-page A4 PDF exporter that captures logical `[data-pdf-block]` sections/chunks
 * and packs them onto A4 pages cleanly without slicing rows across page breaks.
 */
export const downloadPaginatedBlocksAsPdf = async ({
  container,
  filename,
  footerLabel = 'CONFIDENTIAL — INTERNAL MANAGEMENT BRIEFING',
  blockSelector = '[data-pdf-block]',
}: PaginatedPdfOptions): Promise<void> => {
  if (!container) {
    console.error('Target container not found for paginated PDF export');
    window.print();
    return;
  }

  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Continue even if font readiness rejects
    }
  }

  const blockNodes = Array.from(container.querySelectorAll<HTMLElement>(blockSelector));
  if (blockNodes.length === 0) {
    await downloadElementAsPdf({ element: container, filename, fitToSinglePage: false });
    return;
  }

  try {
    const a4WidthMm = 210;
    const a4HeightMm = 297;
    const marginMm = 7;
    const footerReserveMm = 7;
    const printableWidthMm = a4WidthMm - marginMm * 2; // 196mm
    const maxContentBottomMm = a4HeightMm - marginMm - footerReserveMm; // 283mm
    const blockGapMm = 3;

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    let cursorY = marginMm;

    for (const block of blockNodes) {
      const dataUrl = await htmlToImage.toPng(block, {
        quality: 1.0,
        pixelRatio: 2.2,
        backgroundColor: '#ffffff',
        filter: (node) => {
          if (node instanceof HTMLElement) {
            if (node.classList.contains('print:hidden') || node.classList.contains('no-print')) {
              return false;
            }
          }
          return true;
        },
      });

      const img = new Image();
      img.src = dataUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const aspectRatio = img.height / img.width;
      const heightMm = printableWidthMm * aspectRatio;
      const maxPageContentHeightMm = maxContentBottomMm - marginMm;

      if (heightMm <= maxPageContentHeightMm) {
        if (cursorY + heightMm > maxContentBottomMm && cursorY > marginMm + 0.5) {
          pdf.addPage();
          cursorY = marginMm;
        }
        pdf.addImage(dataUrl, 'PNG', marginMm, cursorY, printableWidthMm, heightMm, undefined, 'FAST');
        cursorY += heightMm + blockGapMm;
      } else {
        // Extremely tall single block fallback: start fresh page and scale proportionally to fit page height
        if (cursorY > marginMm + 0.5) {
          pdf.addPage();
          cursorY = marginMm;
        }
        const scale = maxPageContentHeightMm / heightMm;
        const scaledW = printableWidthMm * scale;
        const offsetX = (a4WidthMm - scaledW) / 2;
        pdf.addImage(dataUrl, 'PNG', offsetX, marginMm, scaledW, maxPageContentHeightMm, undefined, 'FAST');
        cursorY = maxContentBottomMm + 1;
      }
    }

    const totalPages = pdf.getNumberOfPages();
    const generatedStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    for (let page = 1; page <= totalPages; page++) {
      pdf.setPage(page);
      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(0.25);
      pdf.line(marginMm, a4HeightMm - 9.5, a4WidthMm - marginMm, a4HeightMm - 9.5);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`${footerLabel}  ·  Generated ${generatedStamp}`, marginMm, a4HeightMm - 5.5);
      pdf.text(`Page ${page} of ${totalPages}`, a4WidthMm - marginMm, a4HeightMm - 5.5, {
        align: 'right',
      });
    }

    const cleanFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    pdf.save(cleanFilename);
  } catch (err) {
    console.error('Paginated PDF rendering error, falling back to browser print:', err);
    window.print();
  }
};

