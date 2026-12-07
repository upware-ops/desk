import { memo, use } from "react";
import { type PendingApproval } from "../../session-logic";
import { ApprovalCard } from "./ApprovalCard";
import { TimelineRowCtx } from "./timelineRowContext";

export const TimelinePendingApprovalRow = memo(function TimelinePendingApprovalRow({
  approval,
}: {
  approval: PendingApproval;
}) {
  const { respondingRequestIds, canOperateThread, onRespondToApproval } = use(TimelineRowCtx);
  return (
    <ApprovalCard
      data-v2-item-type="approval_request"
      approval={approval}
      responding={respondingRequestIds.includes(approval.requestId)}
      canAnswer={canOperateThread}
      onDecide={
        onRespondToApproval === undefined
          ? undefined
          : (decision) => onRespondToApproval(approval.requestId, decision)
      }
    />
  );
});
