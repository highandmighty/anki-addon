#!/usr/bin/env python3
"""Temporary copy of dev-tools/audio-transcription/transcribe_meeting.py
for one-off non-Russian recordings (Hebrew by default).
Writes Markdown next to the recording, split by speaker.

It only reads the ElevenLabs key from dev-tools/audio-transcription/.env.
Logging is currently disabled; the related code is preserved as comments.
No wiki keyterms are used.

Run:
  poetry -C "$DEVTOOLS_PATH" run python transcribe-hebrew.py \
      "/path/to/podcast.mp3" [--language heb]
"""

import argparse
# import logging
import os
import socket
from itertools import groupby
from pathlib import Path

import httpx

TIMEOUT_SECONDS = 900
KEEPALIVE_SECONDS = 30
# LOG_FILE = Path(__file__).with_suffix(".log")


def keepalive_options() -> list[tuple[int, int, int]]:
    idle_option = getattr(socket, "TCP_KEEPIDLE", None) or socket.TCP_KEEPALIVE
    return [
        (socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1),
        (socket.IPPROTO_TCP, idle_option, KEEPALIVE_SECONDS),
        (socket.IPPROTO_TCP, socket.TCP_KEEPINTVL, KEEPALIVE_SECONDS),
        (socket.IPPROTO_TCP, socket.TCP_KEEPCNT, 4),
    ]


PARAGRAPH_PAUSE_SECONDS = 0.5
PARAGRAPH_MIN_SENTENCES = 3
PARAGRAPH_MAX_SENTENCES = 6
SENTENCE_END = {".", "?", "!", "…"}


def timestamp(seconds: float) -> str:
    minutes, secs = divmod(int(seconds), 60)
    return f"{minutes:02d}:{secs:02d}"


def speaker_markdown(words, title: str) -> tuple[str, int]:
    """Group words by speaker; split a long turn into paragraphs at pauses."""
    labels: dict[str, str] = {}
    sections = []
    words = [word for word in words if word.type in {"word", "spacing"}]
    for speaker, turn in groupby(words, key=lambda word: word.speaker_id):
        turn = list(turn)
        label = labels.setdefault(speaker, f"Спикер {len(labels) + 1}")
        paragraphs, current, sentences, previous_end = [], [], 0, None
        for word in turn:
            if (
                word.type == "word"
                and previous_end is not None
                and "".join(current).rstrip()[-1:] in SENTENCE_END
                and (
                    sentences >= PARAGRAPH_MAX_SENTENCES
                    or sentences >= PARAGRAPH_MIN_SENTENCES
                    and word.start - previous_end >= PARAGRAPH_PAUSE_SECONDS
                )
            ):
                paragraphs.append("".join(current).strip())
                current, sentences = [], 0
            current.append(word.text)
            if word.type == "word":
                previous_end = word.end
                if word.text.rstrip()[-1:] in SENTENCE_END:
                    sentences += 1
        paragraphs.append("".join(current).strip())
        paragraphs = [text for text in paragraphs if text]
        if paragraphs:
            start = next(word.start for word in turn if word.type == "word")
            sections.append(
                f"**{label}** ({timestamp(start)})\n\n" + "\n\n".join(paragraphs)
            )
    if not sections:
        raise ValueError("ElevenLabs returned no recognised words")
    return f"# {title}\n\n" + "\n\n".join(sections) + "\n", len(labels)


def main() -> None:
    from dotenv import dotenv_values
    from elevenlabs.client import ElevenLabs

    parser = argparse.ArgumentParser(description="Transcribe a non-Russian recording")
    parser.add_argument("audio_file", type=Path)
    parser.add_argument("--language", default="heb", help="ISO 639-3 code")
    parser.add_argument(
        "--transcription-id",
        help="Rebuild Markdown from a finished ElevenLabs transcript, no upload",
    )
    parser.add_argument("--overwrite", action="store_true",
                        help="With --transcription-id: replace existing Markdown")
    args = parser.parse_args()

    audio_file = args.audio_file.expanduser()
    if not audio_file.is_file():
        parser.error(f"File not found: {audio_file}")
    output_file = audio_file.with_suffix(".md")
    if output_file.exists() and not (args.transcription_id and args.overwrite):
        parser.error(f"Markdown already exists, not sending again: {output_file}")

    devtools = os.environ.get("DEVTOOLS_PATH")
    if not devtools:
        parser.error("DEVTOOLS_PATH is not set")
    environment = dotenv_values(Path(devtools) / "audio-transcription" / ".env")
    api_key = environment.get(environment.get("CURRENT_KEY", ""))
    if not api_key:
        parser.error("Active ElevenLabs key not found in .env")

    # logging.basicConfig(
    #     filename=LOG_FILE, level=logging.INFO, encoding="utf-8",
    #     format="%(asctime)s %(levelname)s %(message)s",
    # )
    if args.transcription_id:
        transcription = ElevenLabs(api_key=api_key).speech_to_text.transcripts.get(
            args.transcription_id
        )
        # logging.info("rebuild file=%s transcription_id=%s",
        #              audio_file.resolve(), args.transcription_id)
    else:
        # logging.info("started file=%s language=%s", audio_file.resolve(), args.language)

        timeout = httpx.Timeout(connect=30.0, read=TIMEOUT_SECONDS,
                                write=TIMEOUT_SECONDS, pool=30.0)
        transport = httpx.HTTPTransport(socket_options=keepalive_options())
        with httpx.Client(transport=transport, timeout=timeout,
                          follow_redirects=True) as http_client:
            client = ElevenLabs(api_key=api_key, timeout=float(TIMEOUT_SECONDS),
                                httpx_client=http_client)
            with audio_file.open("rb") as file:
                transcription = client.speech_to_text.convert(
                    file=file,
                    model_id="scribe_v2",
                    tag_audio_events=False,
                    language_code=args.language,
                    diarize=True,
                    request_options={"timeout_in_seconds": TIMEOUT_SECONDS,
                                     "max_retries": 0},
                )

    transcription_id = args.transcription_id or getattr(
        transcription, "transcription_id", None
    )
    # logging.info("received transcription_id=%s words=%d",
    #              transcription_id, len(transcription.words))
    markdown, speakers = speaker_markdown(transcription.words, audio_file.stem)
    with output_file.open("w" if args.overwrite else "x", encoding="utf-8") as file:
        file.write(markdown)
    # logging.info("saved output=%s speakers=%d", output_file, speakers)
    print(f"Saved to '{output_file}'")
    print(f"Speakers: {speakers}, transcription_id: {transcription_id}")


if __name__ == "__main__":
    main()
