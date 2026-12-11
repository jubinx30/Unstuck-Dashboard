import { useCallLogs } from '../hooks/useAdminQueries';
import { formatDateTimeIST, formatDuration } from '../lib/format';
import { FORMAT_LABELS } from '../lib/labels';

export default function CallLogsSection({ therapistId = null, clientId = null }) {
  const query = useCallLogs({ therapistId, clientId, limit: 25 });
  const logs = query.data || [];

  const totalSeconds = logs.reduce((sum, item) => sum + (Number(item.duration_seconds) || 0), 0);

  return (
    <div className="flex flex-col gap-3 pt-3 border-t border-light-outline-variant/30">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-headline text-[17px] text-light-on-surface">Call Logs</h3>
          <p className="font-body text-[11px] text-light-outline">
            Metadata only · No audio/video recorded
          </p>
        </div>
        {logs.length > 0 && (
          <span className="px-2.5 py-1 rounded-full bg-light-surface-container-low font-mono text-[11px] font-bold text-light-on-surface">
            {logs.length} {logs.length === 1 ? 'call' : 'calls'} · {formatDuration(totalSeconds)}
          </span>
        )}
      </div>

      {query.isLoading ? (
        <p className="font-body text-[12px] text-light-outline">Loading call logs…</p>
      ) : query.isError ? (
        <p className="font-body text-[12px] text-light-outline">
          Call logs unavailable yet (ensure the <code className="font-mono">call_logs</code> table is created).
        </p>
      ) : logs.length === 0 ? (
        <p className="font-body text-[12px] text-light-outline">No calls recorded yet.</p>
      ) : (
        <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
          {logs.map((log) => {
            const peerLabel = therapistId
              ? log.client?.full_name || log.client?.email || 'Client'
              : log.therapist?.display_name || 'Clinician';
            const formatLabel = FORMAT_LABELS[log.format] || log.format || 'Audio';
            const isVideo = String(log.format).toLowerCase() === 'video';

            return (
              <div
                key={log.id}
                className="p-3 rounded-md bg-light-surface-container-low flex flex-col gap-1.5 text-[12px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="material-symbols-outlined text-[15px] text-light-primary shrink-0">
                      {isVideo ? 'videocam' : 'call'}
                    </span>
                    <span className="font-body font-bold text-light-on-surface truncate">
                      {peerLabel}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-light-surface-container text-[10px] font-bold text-light-on-surface-variant">
                      {formatLabel}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-light-primary shrink-0">
                    {log.status === 'active' ? 'Live' : formatDuration(log.duration_seconds)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-light-outline">
                  <div>
                    <span className="block text-[10px] uppercase">Start</span>
                    <span className="text-light-on-surface-variant">{formatDateTimeIST(log.started_at)}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase">End</span>
                    <span className="text-light-on-surface-variant">
                      {log.ended_at ? formatDateTimeIST(log.ended_at) : 'In progress'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
