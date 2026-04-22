import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import {
  Container,
  Box,
  Paper,
  Typography,
  Button,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Alert,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Chip,
  Tooltip,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import PrintIcon from '@mui/icons-material/Print';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import SendIcon from '@mui/icons-material/Send';
import SyncIcon from '@mui/icons-material/Sync';
import dynamic from 'next/dynamic';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { useAuthGuard } from '../../hooks/useAuthGuard';
import { useAuth } from '../../contexts/AuthContext';
import { getInvoice } from '../../firebase/services/invoiceService';
import { useClients } from '../../hooks/useClients';
import { Invoice, BillingProviderType } from '../../types/invoice';
import { StatusBadge } from '../../components/common/StatusBadge';
import { formatDate } from '../../utils/dateFormatter';
import { formatCurrency } from '../../utils/currencyFormatter';
import InvoiceModal from '../../components/invoices/InvoiceModal';
import { useUpdateInvoice } from '../../hooks/useInvoices';

const InvoicePDFDownloadButton = dynamic(
  () => import('../../components/invoices/InvoicePDF').then(m => ({ default: m.InvoicePDFDownloadButton })),
  { ssr: false, loading: () => <span>PDF</span> }
);

const BILLING_ENABLED = process.env.NEXT_PUBLIC_FEATURE_BILLING === 'true';

const PROVIDER_LABELS: Record<BillingProviderType, string> = {
  billcom: 'Bill.com',
  square: 'Square',
};

const InvoiceDetailPage: React.FC = () => {
  useAuthGuard();
  const router = useRouter();
  const { id } = router.query;
  const { currentUser, tenant } = useAuth();
  const { data: clients = [] } = useClients(false);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const updateInvoice = useUpdateInvoice();

  // Billing sync state
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [sendProvider, setSendProvider] = useState<BillingProviderType>('billcom');
  const [sendEmail, setSendEmail] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSuccess, setSyncSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser || !id || typeof id !== 'string') return;
    setLoading(true);
    getInvoice(id, currentUser)
      .then(inv => {
        setInvoice(inv);
        setLoading(false);
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Failed to load invoice');
        setLoading(false);
      });
  }, [currentUser, id]);

  const handleMarkPaid = () => {
    if (!invoice?.id) return;
    updateInvoice.mutate(
      { id: invoice.id, data: { status: 'paid' } },
      { onSuccess: () => setInvoice(prev => prev ? { ...prev, status: 'paid' } : prev) }
    );
  };

  const handleSendToBilling = async () => {
    if (!invoice?.id || !currentUser || !tenant?.id) return;
    setSyncing(true);
    setSyncError(null);
    setSyncSuccess(null);
    try {
      const fn = httpsCallable(getFunctions(), 'syncInvoiceToBilling');
      const result = await fn({
        invoiceId: invoice.id,
        provider: sendProvider,
        tenantId: tenant.id,
        customerEmail: sendEmail,
      }) as { data: { ok: boolean; externalStatus: string; providerUrl?: string } };
      setSyncSuccess(`Invoice sent via ${PROVIDER_LABELS[sendProvider]}. Status: ${result.data.externalStatus}`);
      setSendDialogOpen(false);
      // Refresh invoice to pick up updated fields
      const refreshed = await getInvoice(invoice.id, currentUser);
      if (refreshed) setInvoice(refreshed);
    } catch (err: unknown) {
      setSyncError(err instanceof Error ? err.message : 'Failed to send invoice');
    } finally {
      setSyncing(false);
    }
  };

  const handleCheckBillingStatus = async () => {
    if (!invoice?.id || !currentUser || !tenant?.id) return;
    setSyncing(true);
    setSyncError(null);
    setSyncSuccess(null);
    try {
      const fn = httpsCallable(getFunctions(), 'fetchBillingStatus');
      const result = await fn({ invoiceId: invoice.id, tenantId: tenant.id }) as {
        data: { externalStatus: string; isPaid: boolean; localStatusUpdated: boolean };
      };
      const msg = result.data.isPaid
        ? 'Invoice is marked as paid.'
        : `Current status: ${result.data.externalStatus}`;
      setSyncSuccess(msg);
      if (result.data.localStatusUpdated) {
        setInvoice(prev => prev ? { ...prev, status: 'paid' } : prev);
      }
    } catch (err: unknown) {
      setSyncError(err instanceof Error ? err.message : 'Failed to check status');
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <Container maxWidth="md" sx={{ py: 6, textAlign: 'center' }}>
        <CircularProgress />
      </Container>
    );
  }

  if (error || !invoice) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error">{error ?? 'Invoice not found.'}</Alert>
        <Button startIcon={<ArrowBackIcon />} onClick={() => router.push('/invoices')} sx={{ mt: 2 }}>
          Back to Invoices
        </Button>
      </Container>
    );
  }

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      {BILLING_ENABLED && syncError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setSyncError(null)}>
          {syncError}
        </Alert>
      )}
      {BILLING_ENABLED && syncSuccess && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSyncSuccess(null)}>
          {syncSuccess}
        </Alert>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 1 }}>
        <Button startIcon={<ArrowBackIcon />} onClick={() => router.push('/invoices')} variant="outlined" size="small">
          Back
        </Button>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {invoice.status !== 'paid' && (
            <Button variant="outlined" size="small" onClick={handleMarkPaid} disabled={updateInvoice.isPending}>
              Mark as Paid
            </Button>
          )}
          {BILLING_ENABLED && invoice.status !== 'paid' && (
            <Button
              startIcon={<SendIcon />}
              variant="outlined"
              color="secondary"
              size="small"
              onClick={() => setSendDialogOpen(true)}
            >
              Send via Billing
            </Button>
          )}
          {BILLING_ENABLED && invoice.billingProvider && invoice.externalInvoiceId && (
            <Tooltip title={`Synced to ${PROVIDER_LABELS[invoice.billingProvider]}. Click to check current payment status.`}>
              <Button
                startIcon={syncing ? <CircularProgress size={14} /> : <SyncIcon />}
                variant="outlined"
                size="small"
                onClick={handleCheckBillingStatus}
                disabled={syncing}
              >
                Sync Status
              </Button>
            </Tooltip>
          )}
          <Button startIcon={<EditIcon />} variant="outlined" size="small" onClick={() => setIsEditOpen(true)}>
            Edit
          </Button>
          <Button startIcon={<PrintIcon />} variant="outlined" size="small" onClick={() => window.print()}>
            Print
          </Button>
          <Button startIcon={<PictureAsPdfIcon />} variant="contained" size="small">
            <InvoicePDFDownloadButton
              invoice={invoice}
              clientName={invoice.clientId ? clients.find(c => c.id === invoice.clientId)?.name : undefined}
              label="Download PDF"
            />
          </Button>
        </Box>
      </Box>

      <Paper sx={{ p: 4 }} id="invoice-print-area">
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 4 }}>
          <Box>
            <Typography variant="h4" fontWeight={700}>
              {invoice.invoiceNumber}
            </Typography>
            <StatusBadge status={invoice.status} type="invoice" />
          </Box>
          <Box sx={{ textAlign: 'right' }}>
            <Typography variant="body2" color="text.secondary">Issue Date</Typography>
            <Typography variant="body1">{formatDate(invoice.issueDate)}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Due Date</Typography>
            <Typography variant="body1">{formatDate(invoice.dueDate)}</Typography>
          </Box>
        </Box>

        <Divider sx={{ mb: 3 }} />

        <Table size="small" sx={{ mb: 3 }}>
          <TableHead>
            <TableRow>
              <TableCell><strong>Description</strong></TableCell>
              <TableCell align="right"><strong>Qty</strong></TableCell>
              <TableCell align="right"><strong>Unit Price</strong></TableCell>
              <TableCell align="right"><strong>Amount</strong></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {invoice.lineItems.map((item, idx) => (
              <TableRow key={idx}>
                <TableCell>{item.description}</TableCell>
                <TableCell align="right">{item.quantity}</TableCell>
                <TableCell align="right">{formatCurrency(item.unitPrice)}</TableCell>
                <TableCell align="right">{formatCurrency(item.amount)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Box sx={{ minWidth: 220 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
              <Typography>Subtotal</Typography>
              <Typography>{formatCurrency(invoice.subtotal)}</Typography>
            </Box>
            {invoice.taxRate != null && invoice.taxAmount != null && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography>Tax ({invoice.taxRate}%)</Typography>
                <Typography>{formatCurrency(invoice.taxAmount)}</Typography>
              </Box>
            )}
            <Divider sx={{ my: 1 }} />
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography fontWeight={700}>Total</Typography>
              <Typography fontWeight={700}>{formatCurrency(invoice.total)}</Typography>
            </Box>
          </Box>
        </Box>

        {invoice.notes && (
          <Box sx={{ mt: 4 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>Notes</Typography>
            <Typography variant="body2">{invoice.notes}</Typography>
          </Box>
        )}
      </Paper>

      {/* External billing provider badge */}
      {BILLING_ENABLED && invoice.billingProvider && (
        <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Chip
            size="small"
            label={`Sent via ${PROVIDER_LABELS[invoice.billingProvider]}`}
            color="info"
            variant="outlined"
          />
          {invoice.externalStatus && (
            <Chip size="small" label={`Provider status: ${invoice.externalStatus}`} variant="outlined" />
          )}
          {invoice.lastSyncedAt && (
            <Typography variant="caption" color="text.secondary">
              Last synced {formatDate(invoice.lastSyncedAt)}
            </Typography>
          )}
        </Box>
      )}

      <InvoiceModal
        open={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        onSaveSuccess={() => {
          setIsEditOpen(false);
          if (currentUser && invoice.id) {
            getInvoice(invoice.id, currentUser).then(inv => { if (inv) setInvoice(inv); });
          }
        }}
        initialData={invoice}
        editMode
      />

      {/* Send via Billing Provider dialog */}
      {BILLING_ENABLED && (
        <Dialog open={sendDialogOpen} onClose={() => setSendDialogOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle>Send Invoice via Billing Provider</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              This will create and send the invoice directly through your billing provider. The recipient will receive an email with a payment link.
            </Typography>
            <TextField
              select
              fullWidth
              label="Billing Provider"
              value={sendProvider}
              onChange={e => setSendProvider(e.target.value as BillingProviderType)}
              sx={{ mb: 2 }}
            >
              <MenuItem value="billcom">Bill.com</MenuItem>
              <MenuItem value="square">Square</MenuItem>
            </TextField>
            <TextField
              fullWidth
              label="Customer Email"
              type="email"
              value={sendEmail}
              onChange={e => setSendEmail(e.target.value)}
              placeholder="client@example.com"
              helperText="The invoice will be emailed to this address via the billing provider."
            />
            {syncError && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {syncError}
              </Alert>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setSendDialogOpen(false)}>Cancel</Button>
            <Button
              variant="contained"
              onClick={handleSendToBilling}
              disabled={syncing || !sendEmail}
              startIcon={syncing ? <CircularProgress size={16} /> : <SendIcon />}
            >
              Send Invoice
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Container>
  );
};

export default InvoiceDetailPage;
