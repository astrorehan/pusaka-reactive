import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';

interface Props {
  open: boolean;
  onStay(): void;
  onSave(): void;
  onLeave(): void;
}

export function LeaveDialog({ open, onStay, onSave, onLeave }: Props) {
  return (
    <Sheet open={open} onClose={onStay} size="sm" title="Leave without saving the link?"
      description="Save a copy so you can find the plan and share it with your heirs later."
      footer={<>
        <Button type="button" size="lg" block onClick={onSave}>Download plan link</Button>
        <Button type="button" variant="ghost" block onClick={onLeave}>Leave anyway</Button>
      </>} />
  );
}
