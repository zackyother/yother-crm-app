import { stagingSignIn } from "./staging-actions";

export default function StagingBox() {
  return (
    <div className="card warn">
      <p><b>Test copy with sample data</b></p>
      <p className="muted">Only you can open this page. Nothing here reaches real clients.</p>
      <div className="inline-actions">
        <form action={stagingSignIn}><input type="hidden" name="as" value="owner" /><button>Open my CRM</button></form>
        <form action={stagingSignIn}><input type="hidden" name="as" value="client" /><button>View as a client</button></form>
      </div>
    </div>
  );
}
