
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const apiKey = process.env.SARVAM_API_KEY;

    if (!apiKey) {
      console.error('SARVAM_API_KEY is not configured.');
      return NextResponse.json(
        { error: 'Speech-to-text service is not configured.' },
        { status: 500 }
      );
    }

    const incomingForm = await request.formData();
    const audio = incomingForm.get('file');

    if (!(audio instanceof File) || audio.size === 0) {
      return NextResponse.json(
        { error: 'Please provide an audio recording.' },
        { status: 400 }
      );
    }

    if (audio.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'Audio must be smaller than 10 MB.' },
        { status: 413 }
      );
    }

    const sarvamForm = new FormData();

    const normalizedAudio = new File(
        [audio],
        'recording.webm',
        { type: 'audio/webm' }
        );

    sarvamForm.append('file', normalizedAudio);
    sarvamForm.append('model', 'saaras:v4');
    sarvamForm.append('language_code', 'unknown');
    sarvamForm.append('mode', 'transcribe');

    const response = await fetch(
      'https://api.sarvam.ai/speech-to-text',
      {
        method: 'POST',
        headers: {
          'api-subscription-key': apiKey,
        },
        body: sarvamForm,
        signal: AbortSignal.timeout(35000),
      }
    );

    if (!response.ok) {
      console.error(
        'Sarvam transcription failed:',
        response.status,
        await response.text()
      );

      return NextResponse.json(
        { error: 'Could not transcribe the recording. Please try again.' },
        { status: 502 }
      );
    }

    const result = await response.json();

    if (
      typeof result.transcript !== 'string' ||
      !result.transcript.trim()
    ) {
      return NextResponse.json(
        { error: 'No speech was detected. Please try again.' },
        { status: 422 }
      );
    }

    return NextResponse.json({
      transcript: result.transcript.trim(),
      language_code: result.language_code ?? null,
    });
  } catch (error) {
    console.error('Speech-to-text API error:', error);

    return NextResponse.json(
      { error: 'Speech transcription failed. Please try again.' },
      { status: 500 }
    );
  }
}
