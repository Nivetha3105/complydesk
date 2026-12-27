import { redirect } from 'next/navigation';

export default function ReviewWorkspaceIndex() {
  redirect('/reviewer/queue');
}
