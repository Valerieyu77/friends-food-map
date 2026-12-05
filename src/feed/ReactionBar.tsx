import { useState } from "react";
import { stickerUrl } from "../../shared/avatars.js";
import type { ReactionId } from "../../shared/reactions.js";
import type { Reaction } from "../../shared/types.js";
import { useGroupData } from "../groupData.js";
import { groupReactions, reactorNames } from "../reactionSummary.js";
import { Avatar } from "../screens/Avatar.js";

const FACES = 3;

interface ReactionBarProps {
  reactions: Reaction[];
  isMine: boolean;
  onToggle: (reaction: ReactionId) => void;
}

/**
 * Friends' reactions to a rating or a dish. On a friend's every reaction is a button to add or take back;
 * on your own you only see the ones friends left. Tapping who reacted lists the names under each one.
 */
export function ReactionBar({ reactions, isMine, onToggle }: ReactionBarProps) {
  const { session } = useGroupData();
  const [showNames, setShowNames] = useState(false);
  const myId = session.member.id;
  const groups = groupReactions(reactions, myId);
  const shown = isMine ? groups.filter((group) => group.members.length > 0) : groups;
  if (shown.length === 0) return null;
  const people = [...new Map(reactions.map((item) => [item.member.id, item.member])).values()];

  return (
    <div className="reactions">
      <div className="reaction-row" role="group" aria-label="Reactions">
        {shown.map((group) => {
          const count = group.members.length;
          const content = (
            <>
              <img src={stickerUrl(group.sticker)} alt="" width={22} height={22} />
              {count > 0 && <span>{count}</span>}
            </>
          );
          const label = `${group.label}${count > 0 ? `, ${count}` : ""}`;
          return isMine ? (
            <span key={group.id} className="reaction" aria-label={label} title={group.label}>{content}</span>
          ) : (
            <button
              key={group.id}
              type="button"
              className={group.mine ? "reaction mine" : "reaction"}
              aria-pressed={group.mine}
              aria-label={label}
              title={group.label}
              onClick={() => onToggle(group.id)}
            >
              {content}
            </button>
          );
        })}
      </div>
      {people.length > 0 && (
        <button type="button" className="reactors" aria-expanded={showNames} onClick={() => setShowNames((open) => !open)}>
          <span className="reactor-faces" aria-hidden="true">
            {people.slice(0, FACES).map((member) => (
              <Avatar key={member.id} name={member.name} avatar={member.avatar} size={20} />
            ))}
          </span>
          {reactorNames(reactions, myId)} reacted
        </button>
      )}
      {showNames && (
        <ul className="reactor-list">
          {groups
            .filter((group) => group.members.length > 0)
            .map((group) => (
              <li key={group.id}>
                <img src={stickerUrl(group.sticker)} alt={group.label} width={18} height={18} />
                {group.members.map((member) => (member.id === myId ? "You" : member.name)).join(", ")}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
