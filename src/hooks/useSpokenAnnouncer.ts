import { useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";

import { phraseGlossEs, phraseText, type CountdownPlayer } from "@/lib/spoken";

interface Args {
  playerRef: RefObject<CountdownPlayer | null>;
  setSpokenText: Dispatch<SetStateAction<string>>;
  setSpokenGloss: Dispatch<SetStateAction<string>>;
}

/** Bridges the spoken-phrase engine to the on-screen transcript. */
export function useSpokenAnnouncer({ playerRef, setSpokenText, setSpokenGloss }: Args): void {
  useEffect(() => {
    playerRef.current!.onSpeak = (names) => {
      // The clip set is a Chinese voice bank; the screen transcript is the
      // Spanish message the operator actually needs to read.
      const gloss = phraseGlossEs(names);
      const text = gloss || phraseText(names);
      if (text) {
        setSpokenText(text);
        setSpokenGloss("");
        console.log("vrem-spoken: " + text);
      }
    };
  }, [playerRef, setSpokenText, setSpokenGloss]);
}
