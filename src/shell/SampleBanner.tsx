import { useGroupData } from "../groupData.js";
import { SAMPLE_TOKEN } from "../sample/sampleServer.js";
import { loadAccountToken } from "../session.js";

/** Across the top of every page in the sample group: what it is, and the way out to a real account. */
export function SampleBanner() {
  const { logOut } = useGroupData();
  if (loadAccountToken() !== SAMPLE_TOKEN) return null;
  return (
    <div className="sample-banner" role="note">
      <span>
        <strong>Sample group.</strong> Made-up friends; what you do here resets when you leave.
      </span>
      <button type="button" className="button primary dark small" onClick={logOut}>Sign up</button>
    </div>
  );
}
