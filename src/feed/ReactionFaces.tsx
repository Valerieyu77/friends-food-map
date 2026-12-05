import { stickerUrl } from "../../shared/avatars.js";
import type { Reaction } from "../../shared/types.js";
import { groupReactions } from "../reactionSummary.js";

/** The reactions on a card: each kind friends left, and how many in all. */
export function ReactionFaces({ reactions, myMemberId }: { reactions: Reaction[]; myMemberId: string }) {
  if (reactions.length === 0) return null;
  const left = groupReactions(reactions, myMemberId).filter((group) => group.members.length > 0);
  return (
    <span className="pick-reactions" aria-label={`${reactions.length} ${reactions.length === 1 ? "reaction" : "reactions"}`}>
      {left.map((group) => <img key={group.id} src={stickerUrl(group.sticker)} alt="" width={18} height={18} />)}
      <span aria-hidden="true">{reactions.length}</span>
    </span>
  );
}
