import { useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { stickerUrl } from "../../shared/avatars.js";
import { cuisineById } from "../../shared/cuisines.js";
import type { Entry, Member, SavedPlace } from "../../shared/types.js";
import { cuisineSticker, cuisineTint } from "../cuisineArt.js";
import { Avatar } from "../screens/Avatar.js";
import { Icon } from "../shell/Icon.js";
import { timeAgo } from "../time.js";
import { ReactionFaces } from "./ReactionFaces.js";
import { ScoreBadge } from "./ScoreBadge.js";

// Heights of the top part of a card, in pixels; the grid also uses them to keep its columns level.
const PHOTO_HEIGHT = 210;
const TILE_HEIGHT = 150;
// Roughly how tall the text under the picture is, with and without a note.
const TEXT_HEIGHT = 78;
const NOTE_HEIGHT = 22;

/** About how tall a card will be, so the grid can put the next one under the shorter column. */
export function pickCardHeight(entry: Entry): number {
  return (entry.photoUrls.length > 0 ? PHOTO_HEIGHT : TILE_HEIGHT) + TEXT_HEIGHT + (entry.note ? NOTE_HEIGHT : 0);
}

interface PlaceArtProps {
  photo: string | undefined;
  photoAlt: string;
  cuisine: string | undefined;
  /** Missing for a place nobody has rated yet, which shows no score. */
  score?: number;
  scoreLabel?: string;
  /** The same height with or without a photo, for a row of small cards; otherwise photos get more room. */
  height?: number;
  /** Drawn on top of the picture, such as a button in its corner. */
  children?: ReactNode;
}

/** What fills a card's picture box: the photo, else the cuisine's sticker (or emoji). The box sets the cuisine's tint behind it. */
export function ArtPicture({ photo, photoAlt, cuisine, fallbackEmoji = "🍽️" }: { photo: string | undefined; photoAlt: string; cuisine: string | undefined; fallbackEmoji?: string }) {
  // A photo that fails to load (a bad network, a blocked site) shows the sticker instead of its alt text.
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const sticker = cuisineSticker(cuisine);
  if (photo && photo !== failedPhoto) return <img src={photo} alt={photoAlt} className="pick-photo" loading="lazy" onError={() => setFailedPhoto(photo)} />;
  if (sticker) return <img src={stickerUrl(sticker)} alt="" width={72} height={72} />;
  return <span className="pick-emoji" aria-hidden="true">{cuisineById(cuisine)?.emoji ?? fallbackEmoji}</span>;
}

/** The top of a card: a photo, or the cuisine's sticker on its tint, with the score (if any) in a white pill. */
export function PlaceArt({ photo, photoAlt, cuisine, score, scoreLabel, height, children }: PlaceArtProps) {
  return (
    <div className="pick-art" style={{ height: height ?? (photo ? PHOTO_HEIGHT : TILE_HEIGHT), background: cuisineTint(cuisine) }}>
      <ArtPicture photo={photo} photoAlt={photoAlt} cuisine={cuisine} />
      {score !== undefined && <ScoreBadge score={score} label={scoreLabel} size="small" />}
      {children}
    </div>
  );
}

interface PickCardProps {
  entry: Entry;
  myMemberId: string;
  /** False on a friend's own page, where every card is theirs. */
  showWho?: boolean;
}

/** One friend's rating as a card: the photo (or a cuisine sticker), the score, where, and who. Opens the place's page. */
export function PickCard({ entry, myMemberId, showWho = true }: PickCardProps) {
  const { place, member } = entry;
  const firstLine = entry.note?.split("\n")[0].trim();

  return (
    <Link to={`/places/${place.id}`} className="pick-card">
      <PlaceArt photo={entry.photoUrls[0]} photoAlt={`${member.name}'s photo at ${place.name}`} cuisine={place.cuisine} score={entry.rating} />
      <div className="pick-text">
        <strong>{place.name}</strong>
        {firstLine ? <span className="pick-note">“{firstLine}”</span> : place.city && <span className="meta">{place.city}</span>}
        {showWho ? (
          <span className="pick-by">
            <Avatar name={member.name} avatar={member.avatar} size={20} />
            <span className="pick-by-name">{member.id === myMemberId ? "You" : member.name}</span>
            <span>· {timeAgo(entry.createdAt)}</span>
          </span>
        ) : (
          <span className="pick-by">{timeAgo(entry.createdAt)}</span>
        )}
        <ReactionFaces reactions={entry.reactions} myMemberId={myMemberId} />
      </div>
    </Link>
  );
}

/** How tall a card with a photo and no note is. */
export const PHOTO_CARD_HEIGHT = PHOTO_HEIGHT + TEXT_HEIGHT;

/** How tall a want-to-go card is: the tile and the text under it. */
export function wishCardHeight(saved: SavedPlace): number {
  return (saved.photoUrls.length > 0 ? PHOTO_HEIGHT : TILE_HEIGHT) + TEXT_HEIGHT;
}

interface WishNewsCardProps {
  saved: SavedPlace;
  /** Who added it; missing when they have left the group. */
  member: Member | undefined;
  myMemberId: string;
}

/** Someone adding a place to Want to go, as a card among friends' ratings. Opens the place's page. */
export function WishNewsCard({ saved, member, myMemberId }: WishNewsCardProps) {
  const { place } = saved;
  const name = saved.memberId === myMemberId ? "You" : (member?.name ?? "A friend");
  return (
    <Link to={`/places/${place.id}`} className="pick-card">
      <PlaceArt photo={saved.photoUrls[0]} photoAlt={`${name}'s photo of ${place.name}`} cuisine={place.cuisine}>
        <span className="news-badge"><Icon name="bookmark" size={14} />Want to go</span>
      </PlaceArt>
      <div className="pick-text">
        <strong>{place.name}</strong>
        {place.city && <span className="meta">{place.city}</span>}
        <span className="pick-by">
          <Avatar name={member?.name ?? name} avatar={member?.avatar} size={20} />
          <span className="pick-by-name">{name}</span>
          <span>· {timeAgo(saved.savedAt)}</span>
        </span>
      </div>
    </Link>
  );
}
