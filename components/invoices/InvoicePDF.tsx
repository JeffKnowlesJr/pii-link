import React from 'react';
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  PDFDownloadLink,
} from '@react-pdf/renderer';
import { Invoice } from '../../types/invoice';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    fontSize: 11,
    padding: 48,
    color: '#1a1a1a',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontFamily: 'Helvetica-Bold',
    color: '#1565C0',
    marginBottom: 4,
  },
  metaLabel: {
    fontSize: 9,
    color: '#757575',
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 11,
    marginBottom: 8,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: '#757575',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    paddingBottom: 4,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f5f5f5',
    padding: '6 8',
    borderRadius: 2,
    marginBottom: 2,
  },
  tableRow: {
    flexDirection: 'row',
    padding: '5 8',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  colDesc: { flex: 3 },
  colQty: { flex: 1, textAlign: 'right' },
  colPrice: { flex: 1, textAlign: 'right' },
  colAmount: { flex: 1, textAlign: 'right' },
  headerText: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: '#616161',
  },
  totalsContainer: {
    alignItems: 'flex-end',
    marginTop: 8,
  },
  totalsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 200,
    marginBottom: 4,
  },
  totalsDivider: {
    width: 200,
    borderBottomWidth: 1,
    borderBottomColor: '#bdbdbd',
    marginBottom: 4,
  },
  totalLabel: { fontSize: 11, fontFamily: 'Helvetica-Bold' },
  totalValue: { fontSize: 11, fontFamily: 'Helvetica-Bold' },
  notes: {
    fontSize: 10,
    color: '#424242',
    marginTop: 4,
  },
  footer: {
    position: 'absolute',
    bottom: 32,
    left: 48,
    right: 48,
    textAlign: 'center',
    fontSize: 9,
    color: '#9e9e9e',
  },
});

const fmt = (n: number, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(n);

const fmtDate = (d: Date | string) =>
  new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

interface InvoicePDFProps {
  invoice: Invoice;
  clientName?: string;
}

export const InvoicePDFDocument: React.FC<InvoicePDFProps> = ({ invoice, clientName }) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>INVOICE</Text>
          <Text style={{ fontSize: 13, fontFamily: 'Helvetica-Bold' }}>{invoice.invoiceNumber}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.metaLabel}>Issue Date</Text>
          <Text style={styles.metaValue}>{fmtDate(invoice.issueDate)}</Text>
          <Text style={styles.metaLabel}>Due Date</Text>
          <Text style={styles.metaValue}>{fmtDate(invoice.dueDate)}</Text>
          <Text style={styles.metaLabel}>Status</Text>
          <Text style={{ ...styles.metaValue, fontFamily: 'Helvetica-Bold', textTransform: 'uppercase' }}>
            {invoice.status}
          </Text>
        </View>
      </View>

      {clientName && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Bill To</Text>
          <Text style={{ fontSize: 12, fontFamily: 'Helvetica-Bold' }}>{clientName}</Text>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Services</Text>
        <View style={styles.tableHeader}>
          <Text style={[styles.headerText, styles.colDesc]}>Description</Text>
          <Text style={[styles.headerText, styles.colQty]}>Qty</Text>
          <Text style={[styles.headerText, styles.colPrice]}>Unit Price</Text>
          <Text style={[styles.headerText, styles.colAmount]}>Amount</Text>
        </View>
        {invoice.lineItems.map((item, idx) => (
          <View style={styles.tableRow} key={idx}>
            <Text style={styles.colDesc}>{item.description}</Text>
            <Text style={styles.colQty}>{item.quantity}</Text>
            <Text style={styles.colPrice}>{fmt(item.unitPrice, invoice.currency)}</Text>
            <Text style={styles.colAmount}>{fmt(item.amount, invoice.currency)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.totalsContainer}>
        <View style={styles.totalsRow}>
          <Text>Subtotal</Text>
          <Text>{fmt(invoice.subtotal, invoice.currency)}</Text>
        </View>
        {invoice.taxRate != null && invoice.taxAmount != null && invoice.taxRate > 0 && (
          <View style={styles.totalsRow}>
            <Text>Tax ({invoice.taxRate}%)</Text>
            <Text>{fmt(invoice.taxAmount, invoice.currency)}</Text>
          </View>
        )}
        <View style={styles.totalsDivider} />
        <View style={styles.totalsRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>{fmt(invoice.total, invoice.currency)}</Text>
        </View>
      </View>

      {invoice.notes && (
        <View style={{ marginTop: 32 }}>
          <Text style={styles.sectionTitle}>Notes</Text>
          <Text style={styles.notes}>{invoice.notes}</Text>
        </View>
      )}

      <Text style={styles.footer}>
        Generated by Pii.link — {new Date().toLocaleDateString()}
      </Text>
    </Page>
  </Document>
);

interface DownloadButtonProps extends InvoicePDFProps {
  label?: string;
}

export const InvoicePDFDownloadButton: React.FC<DownloadButtonProps> = ({ invoice, clientName, label = 'Download PDF' }) => (
  <PDFDownloadLink
    document={<InvoicePDFDocument invoice={invoice} clientName={clientName} />}
    fileName={`${invoice.invoiceNumber}.pdf`}
    style={{ textDecoration: 'none' }}
  >
    {({ loading }) => loading ? 'Preparing PDF…' : label}
  </PDFDownloadLink>
);
