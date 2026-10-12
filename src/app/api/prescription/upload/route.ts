
import { NextResponse } from 'next/server';
import { SarvamAIClient } from 'sarvamai';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  let tempDir: string | undefined;

  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: 'Please upload a valid file.' },
        { status: 400 }
      );
    }

    // Keep the API key server-side only.
    const apiKey = process.env.SARVAM_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: 'Sarvam API key is not configured.' },
        { status: 500 }
      );
    }

    // Avoid unsafe filenames and collisions between uploads.
    const extension = path.extname(file.name).toLowerCase();
    tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'scan2save-')
    );

    const tempFilePath = path.join(
      tempDir,
      `upload-${randomUUID()}${extension}`
    );

    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(tempFilePath, buffer);

    const client = new SarvamAIClient({
      apiSubscriptionKey: apiKey,
    });

    const job = await client.docAi.digitise({
      file: [fs.createReadStream(tempFilePath)],
      language: 'en-IN',
      output_format: 'md',
    });

    return NextResponse.json({
      job_id: job.job_id,
      status: job.status,
    });
  } catch (error) {
    console.error('Prescription upload API error:', error);

    return NextResponse.json(
      { error: 'Prescription processing could not be started.' },
      { status: 500 }
    );
  } finally {
    if (tempDir) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch (error) {
        console.error('Temporary upload cleanup failed:', error);
      }
    }
  }
}
