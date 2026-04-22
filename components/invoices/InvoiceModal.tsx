import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  MenuItem,
  Box,
  Typography,
  Divider,
  IconButton,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Alert,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';

import { useAuth } from '../../contexts/AuthContext';
import { useClients } from '../../hooks/useClients';
import { useAddInvoice, useUpdateInvoice, useInvoices } from '../../hooks/useInvoices';
import { Invoice, InvoiceLineItem, InvoiceStatus } from '../../types/invoice';
import { generateInvoiceNumber } from '../../firebase/services/invoiceService';

const STATUSES: InvoiceStatus[] = ['draft', 'sent', 'paid', 'overdue', 'cancelled'];

const emptyLine = (): InvoiceLineItem => ({ description: '', quantity: 1, unitPrice: 0, amount: 0 });

interface InvoiceModalProps {
  open: boolean;
  onClose: () => void;
  onSaveSuccess: () => void;
  initialData?: Invoice;
  editMode?: boolean;
}

const InvoiceModal: React.FC<InvoiceModalProps> = ({ open, onClose, onSaveSuccess, initialData, editMode = false }) => {
  const { currentUser } = useAuth();
  const { data: clients = [] } = useClients(false);
  const { data: invoices = [] } = useInvoices();
  const addInvoice = useAddInvoice();
  const updateInvoice = useUpdateInvoice();

  const today = new Date().toISOString().split('T')[0];
  const thirtyDays = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [clientId, setClientId] = useState('');
  const [status, setStatus] = useState<InvoiceStatus>('draft');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState(thirtyDays);
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([emptyLine()]);
  const [taxRate, setTaxRate] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialData) {
      setClientId(initialData.clientId ?? '');
      setStatus(initialData.status);
      setInvoiceNumber(initialData.invoiceNumber);
      setIssueDate(initialData.issueDate instanceof Date
        ? initialData.issueDate.toISOString().split('T')[0]
        : String(initialData.issueDate).split('T')[0]);
      setDueDate(initialData.dueDate instanceof Date
        ? initialData.dueDate.toISOString().split('T')[0]
        : String(initialData.dueDate).split('T')[0]);
      setLineItems(initialData.lineItems.length > 0 ? initialData.lineItems : [emptyLine()]);
      setTaxRate(initialData.taxRate ?? 0);
      setNotes(initialData.notes ?? '');
    } else {
      setClientId('');
      setStatus('draft');
      setInvoiceNumber(generateInvoiceNumber(invoices.length));
      setIssueDate(today);
      setDueDate(thirtyDays);
      setLineItems([emptyLine()]);
      setTaxRate(0);
      setNotes('');
    }
    setError(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialData, invoices.length]);

  const updateLine = (idx: number, field: keyof InvoiceLineItem, value: string | number) => {
    setLineItems(prev => {
      const updated = prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, [field]: value };
        next.amount = Number(next.quantity) * Number(next.unitPrice);
        return next;
      });
      return updated;
    });
  };

  const subtotal = lineItems.reduce((sum, l) => sum + l.amount, 0);
  const taxAmount = taxRate > 0 ? subtotal * (taxRate / 100) : 0;
  const total = subtotal + taxAmount;

  const handleSave = async () => {
    setError(null);
    if (!currentUser) return;
    if (!clientId) { setError('Please select a client.'); return; }
    if (lineItems.some(l => !l.description)) { setError('All line items need a description.'); return; }

    const payload: Omit<Invoice, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
      clientId,
      invoiceNumber,
      status,
      issueDate: new Date(issueDate),
      dueDate: new Date(dueDate),
      lineItems,
      subtotal,
      taxRate: taxRate || undefined,
      taxAmount: taxAmount || undefined,
      total,
      notes: notes || undefined,
      currency: 'USD',
    };

    try {
      if (editMode && initialData?.id) {
        await updateInvoice.mutateAsync({ id: initialData.id, data: payload });
      } else {
        await addInvoice.mutateAsync(payload);
      }
      onSaveSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const isPending = addInvoice.isPending || updateInvoice.isPending;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{editMode ? 'Edit Invoice' : 'New Invoice'}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2 }}>
          <TextField
            label="Invoice Number"
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            size="small"
            sx={{ flex: 1, minWidth: 160 }}
          />
          <TextField
            select
            label="Client"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            size="small"
            sx={{ flex: 2, minWidth: 200 }}
            required
          >
            {clients.map(c => (
              <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
            size="small"
            sx={{ flex: 1, minWidth: 130 }}
          >
            {STATUSES.map(s => <MenuItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</MenuItem>)}
          </TextField>
        </Box>

        <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
          <TextField
            label="Issue Date"
            type="date"
            value={issueDate}
            onChange={(e) => setIssueDate(e.target.value)}
            size="small"
            InputLabelProps={{ shrink: true }}
            sx={{ flex: 1 }}
          />
          <TextField
            label="Due Date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            size="small"
            InputLabelProps={{ shrink: true }}
            sx={{ flex: 1 }}
          />
          <TextField
            label="Tax Rate (%)"
            type="number"
            value={taxRate}
            onChange={(e) => setTaxRate(Number(e.target.value))}
            size="small"
            inputProps={{ min: 0, max: 100, step: 0.5 }}
            sx={{ flex: 1 }}
          />
        </Box>

        <Typography variant="subtitle2" sx={{ mb: 1 }}>Line Items</Typography>
        <Table size="small" sx={{ mb: 1 }}>
          <TableHead>
            <TableRow>
              <TableCell>Description</TableCell>
              <TableCell align="right" sx={{ width: 80 }}>Qty</TableCell>
              <TableCell align="right" sx={{ width: 110 }}>Unit Price</TableCell>
              <TableCell align="right" sx={{ width: 110 }}>Amount</TableCell>
              <TableCell sx={{ width: 40 }} />
            </TableRow>
          </TableHead>
          <TableBody>
            {lineItems.map((item, idx) => (
              <TableRow key={idx}>
                <TableCell>
                  <TextField
                    value={item.description}
                    onChange={(e) => updateLine(idx, 'description', e.target.value)}
                    size="small"
                    fullWidth
                    placeholder="Description"
                    variant="standard"
                  />
                </TableCell>
                <TableCell align="right">
                  <TextField
                    value={item.quantity}
                    onChange={(e) => updateLine(idx, 'quantity', Number(e.target.value))}
                    size="small"
                    type="number"
                    inputProps={{ min: 0, step: 0.25 }}
                    variant="standard"
                    sx={{ width: 70 }}
                  />
                </TableCell>
                <TableCell align="right">
                  <TextField
                    value={item.unitPrice}
                    onChange={(e) => updateLine(idx, 'unitPrice', Number(e.target.value))}
                    size="small"
                    type="number"
                    inputProps={{ min: 0, step: 0.01 }}
                    variant="standard"
                    sx={{ width: 90 }}
                  />
                </TableCell>
                <TableCell align="right">
                  <Typography variant="body2">${item.amount.toFixed(2)}</Typography>
                </TableCell>
                <TableCell>
                  {lineItems.length > 1 && (
                    <IconButton size="small" onClick={() => setLineItems(prev => prev.filter((_, i) => i !== idx))}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <Button size="small" startIcon={<AddIcon />} onClick={() => setLineItems(prev => [...prev, emptyLine()])}>
          Add Line Item
        </Button>

        <Divider sx={{ my: 2 }} />

        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Box sx={{ minWidth: 220 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
              <Typography variant="body2">Subtotal</Typography>
              <Typography variant="body2">${subtotal.toFixed(2)}</Typography>
            </Box>
            {taxRate > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                <Typography variant="body2">Tax ({taxRate}%)</Typography>
                <Typography variant="body2">${taxAmount.toFixed(2)}</Typography>
              </Box>
            )}
            <Divider sx={{ my: 0.5 }} />
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography fontWeight={700}>Total</Typography>
              <Typography fontWeight={700}>${total.toFixed(2)}</Typography>
            </Box>
          </Box>
        </Box>

        <TextField
          label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          multiline
          rows={2}
          fullWidth
          size="small"
          sx={{ mt: 2 }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={isPending}>Cancel</Button>
        <Button onClick={handleSave} variant="contained" disabled={isPending}>
          {isPending ? 'Saving…' : editMode ? 'Update Invoice' : 'Create Invoice'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default InvoiceModal;
