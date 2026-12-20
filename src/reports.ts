import PDFDocument from 'pdfkit';
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { ContractRecord } from './types.js';

export async function generatePdfReport(docRecord: ContractRecord): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).font('Helvetica-Bold').text('Contract Risk Analysis Report', {
      align: 'center',
    });
    doc.moveDown(0.5);
    doc
      .fontSize(10)
      .font('Helvetica')
      .fillColor('#444444')
      .text(`Document: ${docRecord.filename}`, { align: 'center' })
      .text(`Analyzed on: ${docRecord.uploadDate} | Uploaded by: ${docRecord.uploadedBy}`, {
        align: 'center',
      });
    doc.fillColor('#000000').moveDown(1.5);

    doc.fontSize(14).font('Helvetica-Bold').text('Executive Summary');
    doc.moveDown(0.3);
    doc
      .fontSize(10)
      .font('Helvetica')
      .text(docRecord.executiveSummary || 'N/A', { align: 'left' });
    doc.moveDown(1);

    doc.fontSize(14).font('Helvetica-Bold').text('Contract Details');
    doc.moveDown(0.4);
    const details: Array<[string, string]> = [
      ['Contract Type', docRecord.contractType || 'Not specified'],
      [
        'Parties Involved',
        docRecord.partiesInvolved?.length
          ? docRecord.partiesInvolved.join(', ')
          : 'Not specified',
      ],
      ['Effective Date', docRecord.effectiveDate || 'Not specified'],
      ['Expiry Date', docRecord.expiryDate || 'Not specified'],
      ['Payment Terms', docRecord.paymentTerms || 'Not specified'],
      ['Renewal Clause', docRecord.renewalClause || 'Not specified'],
      ['Confidentiality Clause', docRecord.confidentialityClause || 'Not specified'],
      ['Termination Clause', docRecord.terminationClause || 'Not specified'],
    ];

    doc.fontSize(10);
    for (const [label, value] of details) {
      doc.font('Helvetica-Bold').text(`${label}: `, { continued: true });
      doc.font('Helvetica').text(value);
      doc.moveDown(0.2);
    }

    if (docRecord.responsibilities?.length) {
      doc.moveDown(0.4);
      doc.font('Helvetica-Bold').text('Key Responsibilities:');
      doc.font('Helvetica');
      for (const item of docRecord.responsibilities) {
        doc.text(`• ${item}`, { indent: 12 });
      }
    }
    doc.moveDown(1);

    doc
      .fontSize(14)
      .font('Helvetica-Bold')
      .text(`Risk Assessment (Overall Score: ${docRecord.riskScore}/100)`);
    doc.moveDown(0.4);

    if (!docRecord.risks || docRecord.risks.length === 0) {
      doc.fontSize(10).font('Helvetica').text('No significant risks detected.');
    } else {
      for (const risk of docRecord.risks) {
        doc
          .fontSize(10)
          .font('Helvetica-Bold')
          .text(
            `[${risk.severity}] ${risk.title} (${risk.risk_type}) — Confidence: ${risk.confidence_score}%`
          );
        doc
          .fontSize(9.5)
          .font('Helvetica')
          .fillColor('#333333')
          .text(risk.explanation, { indent: 12 });
        doc.fillColor('#000000').moveDown(0.4);
      }
    }
    doc.moveDown(0.8);

    doc.fontSize(14).font('Helvetica-Bold').text('Recommended Actions');
    doc.moveDown(0.3);
    doc.fontSize(10).font('Helvetica');
    const actions = docRecord.recommendedActions ?? [];
    if (actions.length === 0) {
      doc.text('None listed.');
    } else {
      for (const action of actions) {
        doc.text(`• ${action}`, { indent: 12 });
      }
    }

    doc.end();
  });
}

export async function generateDocxReport(docRecord: ContractRecord): Promise<Buffer> {
  const detailRows: Array<[string, string]> = [
    ['Contract Type', docRecord.contractType || 'Not specified'],
    [
      'Parties Involved',
      docRecord.partiesInvolved?.length
        ? docRecord.partiesInvolved.join(', ')
        : 'Not specified',
    ],
    ['Effective Date', docRecord.effectiveDate || 'Not specified'],
    ['Expiry Date', docRecord.expiryDate || 'Not specified'],
    ['Payment Terms', docRecord.paymentTerms || 'Not specified'],
    ['Renewal Clause', docRecord.renewalClause || 'Not specified'],
    ['Confidentiality Clause', docRecord.confidentialityClause || 'Not specified'],
    ['Termination Clause', docRecord.terminationClause || 'Not specified'],
  ];

  const detailsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: detailRows.map(
      ([label, value]) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 30, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ children: [new TextRun({ text: label, bold: true })] })],
            }),
            new TableCell({
              width: { size: 70, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ text: value })],
            }),
          ],
        })
    ),
  });

  const children: Array<Paragraph | Table> = [
    new Paragraph({
      text: 'Contract Risk Analysis Report',
      heading: HeadingLevel.TITLE,
    }),
    new Paragraph({ text: `Document: ${docRecord.filename}` }),
    new Paragraph({
      text: `Analyzed on: ${docRecord.uploadDate} | Uploaded by: ${docRecord.uploadedBy}`,
    }),
    new Paragraph({ text: '' }),
    new Paragraph({
      text: 'Executive Summary',
      heading: HeadingLevel.HEADING_1,
    }),
    new Paragraph({ text: docRecord.executiveSummary || 'N/A' }),
    new Paragraph({ text: '' }),
    new Paragraph({
      text: 'Contract Details',
      heading: HeadingLevel.HEADING_1,
    }),
    detailsTable,
    new Paragraph({ text: '' }),
    new Paragraph({
      text: `Risk Assessment (Overall Score: ${docRecord.riskScore}/100)`,
      heading: HeadingLevel.HEADING_1,
    }),
  ];

  if (!docRecord.risks || docRecord.risks.length === 0) {
    children.push(new Paragraph({ text: 'No significant risks detected.' }));
  } else {
    for (const risk of docRecord.risks) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `[${risk.severity}] ${risk.title} (${risk.risk_type}) — Confidence: ${risk.confidence_score}%: `,
              bold: true,
            }),
            new TextRun({ text: risk.explanation }),
          ],
        })
      );
    }
  }

  children.push(
    new Paragraph({ text: '' }),
    new Paragraph({
      text: 'Recommended Actions',
      heading: HeadingLevel.HEADING_1,
    })
  );

  for (const action of docRecord.recommendedActions ?? []) {
    children.push(
      new Paragraph({
        text: action,
        bullet: { level: 0 },
      })
    );
  }

  const doc = new Document({
    sections: [{ children }],
  });

  return Packer.toBuffer(doc);
}
