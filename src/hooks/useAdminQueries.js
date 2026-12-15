import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as overviewApi from '../api/overview';
import * as bookingsApi from '../api/bookings';
import * as cliniciansApi from '../api/clinicians';
import * as applicationsApi from '../api/applications';
import * as clientsApi from '../api/clients';
import * as payoutsApi from '../api/payouts';
import * as settingsApi from '../api/settings';
import * as auditApi from '../api/audit';
import * as callLogsApi from '../api/callLogs';
import * as metricsApi from '../api/metrics';

export const PAGE_SIZE = 25;

export function useAdminCounts() {
  return useQuery({
    queryKey: ['admin', 'counts'],
    queryFn: overviewApi.getCounts,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
}

export function useAdminOverview() {
  return useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: overviewApi.getOverview,
    staleTime: 60_000,
  });
}

export function usePlatformMetrics() {
  return useQuery({
    queryKey: ['admin', 'platform-metrics'],
    queryFn: metricsApi.getPlatformMetrics,
    staleTime: 30_000,
  });
}

export function useBookingsList(filters) {
  return useQuery({
    queryKey: ['admin', 'bookings', filters],
    queryFn: () => bookingsApi.listBookings({ limit: PAGE_SIZE, ...filters }),
    placeholderData: keepPreviousData,
    refetchInterval: 10_000,
  });
}

export function useCallLogs({ therapistId = null, clientId = null, bookingId = null, limit = 25 } = {}) {
  return useQuery({
    queryKey: ['admin', 'call-logs', therapistId, clientId, bookingId, limit],
    queryFn: () => callLogsApi.listCallLogs({ therapistId, clientId, bookingId, limit }),
    enabled: Boolean(therapistId || clientId || bookingId),
  });
}

export function useCliniciansList(filters, enabled = true) {
  return useQuery({
    queryKey: ['admin', 'clinicians', filters],
    queryFn: () => cliniciansApi.listClinicians({ limit: PAGE_SIZE, ...filters }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useClinicianSlots(therapistId, includePast = false) {
  return useQuery({
    queryKey: ['admin', 'slots', therapistId, includePast],
    queryFn: () => cliniciansApi.listSlots({ therapistId, includePast }),
    enabled: Boolean(therapistId),
  });
}

export function useApplicationsList(filters) {
  return useQuery({
    queryKey: ['admin', 'applications', filters],
    queryFn: () => applicationsApi.listApplications({ limit: PAGE_SIZE, ...filters }),
    placeholderData: keepPreviousData,
  });
}

export function useClientsList(filters, enabled = true) {
  return useQuery({
    queryKey: ['admin', 'clients', filters],
    queryFn: () => clientsApi.listClients({ limit: PAGE_SIZE, ...filters }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useFinanceSummary() {
  return useQuery({
    queryKey: ['admin', 'finance-summary'],
    queryFn: payoutsApi.getFinanceSummary,
  });
}

export function usePayoutOverview(filters) {
  return useQuery({
    queryKey: ['admin', 'payout-overview', filters],
    queryFn: () => payoutsApi.listPayoutOverview({ limit: PAGE_SIZE, ...filters }),
    placeholderData: keepPreviousData,
  });
}

export function usePayoutLedger(filters) {
  return useQuery({
    queryKey: ['admin', 'payout-ledger', filters],
    queryFn: () => payoutsApi.listPayouts({ limit: PAGE_SIZE, ...filters }),
    placeholderData: keepPreviousData,
  });
}

export function usePlatformSettings() {
  return useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: settingsApi.getPlatformSettings,
    staleTime: 60_000,
  });
}

export function useAuditLog(filters) {
  return useQuery({
    queryKey: ['admin', 'audit-log', filters],
    queryFn: () => auditApi.listAuditLog({ limit: 50, ...filters }),
    placeholderData: keepPreviousData,
  });
}

function useInvalidator(keys) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'counts'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'platform-metrics'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'audit-log'] });
    for (const key of keys) {
      queryClient.invalidateQueries({ queryKey: ['admin', key] });
    }
  };
}

export function useCreateBooking() {
  const invalidate = useInvalidator(['bookings', 'overview', 'slots', 'clients']);
  return useMutation({
    mutationFn: bookingsApi.createBooking,
    onSuccess: invalidate,
  });
}

export function useCancelBooking() {
  const invalidate = useInvalidator(['bookings', 'overview', 'slots', 'finance-summary']);
  return useMutation({
    mutationFn: bookingsApi.cancelBooking,
    onSuccess: invalidate,
  });
}

export function useRescheduleBooking() {
  const invalidate = useInvalidator(['bookings', 'slots']);
  return useMutation({
    mutationFn: bookingsApi.rescheduleBooking,
    onSuccess: invalidate,
  });
}

export function useCompleteBooking() {
  const invalidate = useInvalidator(['bookings', 'overview', 'finance-summary', 'payout-overview']);
  return useMutation({
    mutationFn: bookingsApi.completeBooking,
    onSuccess: invalidate,
  });
}

export function useCallPresence(bookingId) {
  return useQuery({
    queryKey: ['admin', 'call-presence', bookingId],
    queryFn: () => bookingsApi.getCallPresence(bookingId),
    enabled: Boolean(bookingId),
    refetchInterval: 10_000,
  });
}

export function useCallSummary(bookingId) {
  return useQuery({
    queryKey: ['admin', 'call-summary', bookingId],
    queryFn: () => bookingsApi.getCallSummary(bookingId),
    enabled: Boolean(bookingId),
    refetchInterval: 10_000,
  });
}

export function useSetBookingNote() {
  const invalidate = useInvalidator(['bookings']);
  return useMutation({
    mutationFn: bookingsApi.setBookingNote,
    onSuccess: invalidate,
  });
}

export function useMarkRefunded() {
  const invalidate = useInvalidator(['bookings', 'finance-summary']);
  return useMutation({
    mutationFn: bookingsApi.markRefunded,
    onSuccess: invalidate,
  });
}

export function useSetTherapistStatus() {
  const invalidate = useInvalidator(['clinicians', 'applications', 'overview']);
  return useMutation({
    mutationFn: cliniciansApi.setTherapistStatus,
    onSuccess: invalidate,
  });
}

export function useUpdateTherapist() {
  const invalidate = useInvalidator(['clinicians', 'applications']);
  return useMutation({
    mutationFn: cliniciansApi.updateTherapist,
    onSuccess: invalidate,
  });
}

export function useUpdateClinicianUpi() {
  const invalidate = useInvalidator(['payout-overview', 'clinicians']);
  return useMutation({
    mutationFn: cliniciansApi.updateClinicianUpi,
    onSuccess: invalidate,
  });
}

export function useAddSlot() {
  const invalidate = useInvalidator(['slots', 'clinicians']);
  return useMutation({
    mutationFn: cliniciansApi.addSlot,
    onSuccess: invalidate,
  });
}

export function useRemoveSlot() {
  const invalidate = useInvalidator(['slots', 'clinicians']);
  return useMutation({
    mutationFn: cliniciansApi.removeSlot,
    onSuccess: invalidate,
  });
}

export function useInviteClinician() {
  const invalidate = useInvalidator(['clinicians', 'overview']);
  return useMutation({
    mutationFn: cliniciansApi.inviteClinician,
    onSuccess: invalidate,
  });
}

export function useSetClientStatus() {
  const invalidate = useInvalidator(['clients', 'overview']);
  return useMutation({
    mutationFn: clientsApi.setClientStatus,
    onSuccess: invalidate,
  });
}

export function useAutoSettlePayouts() {
  const invalidate = useInvalidator(['finance-summary', 'payout-overview', 'payout-ledger', 'counts']);
  return useMutation({
    mutationFn: payoutsApi.runAutoSettlePayouts,
    onSuccess: invalidate,
  });
}

export function useSettlePayout() {
  const invalidate = useInvalidator(['payout-overview', 'payout-ledger', 'finance-summary']);
  return useMutation({
    mutationFn: payoutsApi.settlePayout,
    onSuccess: invalidate,
  });
}

export function useSettleAllPayouts() {
  const invalidate = useInvalidator(['payout-overview', 'payout-ledger', 'finance-summary']);
  return useMutation({
    mutationFn: payoutsApi.settleAllPayouts,
    onSuccess: invalidate,
  });
}

export function useUpdateSettings() {
  const invalidate = useInvalidator(['settings']);
  return useMutation({
    mutationFn: settingsApi.updateSettings,
    onSuccess: invalidate,
  });
}

export function useSetMinFee() {
  const invalidate = useInvalidator(['settings', 'clinicians']);
  return useMutation({
    mutationFn: settingsApi.setMinFee,
    onSuccess: invalidate,
  });
}
