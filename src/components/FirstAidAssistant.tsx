
'use client';

import { useState, useRef } from 'react';
import {
  Mic,
  Square,
  Loader2,
  Volume2,
  MessageSquare,
  Send,
} from 'lucide-react';

export default function FirstAidAssistant() {
  const [inputMode, setInputMode] = useState<'voice' | 'text'>('voice');
  const [textInput, setTextInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [firstAidResponse, setFirstAidResponse] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const startRecording = async () => {
    try {
      setError(null);
      setTranscript('');
      setFirstAidResponse('');
      chunksRef.current = [];

      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw new Error(
          'Audio recording is not supported in this browser. Try a recent version of Chrome.'
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      streamRef.current = stream;

      const supportedTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
      ];

      const mimeType = supportedTypes.find((type) =>
        MediaRecorder.isTypeSupported(type)
      );

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        setError('Recording failed. Please try again.');
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        mediaRecorderRef.current = null;
        setIsRecording(false);
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });

        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        mediaRecorderRef.current = null;
        chunksRef.current = [];

        if (!audioBlob.size) {
          setError('No audio was recorded. Please try again.');
          return;
        }

        if (audioBlob.size > 10 * 1024 * 1024) {
          setError('Recording is too large. Please record a shorter message.');
          return;
        }

        setIsProcessing(true);

        try {
          const extension = audioBlob.type.includes('mp4')
            ? 'm4a'
            : audioBlob.type.includes('ogg')
              ? 'ogg'
              : 'webm';

          const formData = new FormData();
          formData.append(
            'file',
            new File([audioBlob], `recording.${extension}`, {
              type: audioBlob.type || 'audio/webm',
            })
          );

          const response = await fetch('/api/speech-to-text', {
            method: 'POST',
            body: formData,
          });

          const data = await response.json();

          if (!response.ok) {
            throw new Error(
              data.error || 'Could not transcribe the recording.'
            );
          }

          if (
            typeof data.transcript !== 'string' ||
            !data.transcript.trim()
          ) {
            throw new Error('No speech was detected. Please try again.');
          }

          setTranscript(data.transcript);
          await processAssistantRequest(data.transcript);
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : 'Speech transcription failed. Please try again.'
          );
        } finally {
          setIsProcessing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      mediaRecorderRef.current = null;
      setIsRecording(false);

      setError(
        err instanceof Error
          ? err.message
          : 'Microphone access failed. Please check your permissions.'
      );
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;

    if (recorder && recorder.state !== 'inactive') {
      setIsRecording(false);
      recorder.stop();
    }
  };

  const handleTextSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!textInput.trim() || isProcessing) return;

    const submittedText = textInput.trim();
    setTranscript(submittedText);
    setTextInput('');
    void processAssistantRequest(submittedText);
  };

  const processAssistantRequest = async (inputText: string) => {
    if (!inputText.trim()) return;

    setIsProcessing(true);
    setError(null);
    setFirstAidResponse('');

    try {
      const response = await fetch('/api/first-aid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: inputText }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || 'Failed to get first-aid guidance.'
        );
      }

      if (!data.text) {
        throw new Error('No first-aid response was returned.');
      }

      setFirstAidResponse(data.text);

      if (data.audioBase64 && audioRef.current) {
        audioRef.current.src = `data:audio/wav;base64,${data.audioBase64}`;

        try {
          await audioRef.current.play();
        } catch {
          setError(
            'The guidance is ready, but audio playback was blocked. Use the text response.'
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to process the request. Please try again.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow p-6 mb-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold flex items-center">
          <Volume2 className="mr-2 text-brand-red" />
          AI First-Aid Assistant
        </h3>

        <div className="flex bg-gray-100 rounded-lg p-1">
          <button
            type="button"
            onClick={() => setInputMode('voice')}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              inputMode === 'voice'
                ? 'bg-white shadow-sm text-brand-red'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Mic size={14} /> Voice
          </button>

          <button
            type="button"
            onClick={() => {
              if (isRecording) stopRecording();
              setInputMode('text');
            }}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              inputMode === 'text'
                ? 'bg-white shadow-sm text-brand-red'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <MessageSquare size={14} /> Text
          </button>
        </div>
      </div>

      <p className="text-sm text-gray-600 mb-6">
        {inputMode === 'voice'
          ? "Click the microphone and describe the patient's condition to get first-aid guidance."
          : "Type the patient's symptoms below to get first-aid instructions."}
      </p>

      <div className="flex flex-col items-center">
        {inputMode === 'voice' ? (
          <>
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isProcessing}
              aria-label={isRecording ? 'Stop recording' : 'Start recording'}
              className={`w-20 h-20 rounded-full flex items-center justify-center text-white transition-all ${
                isRecording
                  ? 'bg-red-600 animate-pulse scale-110'
                  : 'bg-brand-red hover:bg-red-700'
              } ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {isRecording ? <Square size={32} /> : <Mic size={32} />}
            </button>

            <p className="mt-4 text-sm font-medium text-gray-500">
              {isRecording
                ? 'Recording... click to submit'
                : 'Click to speak'}
            </p>
          </>
        ) : (
          <form onSubmit={handleTextSubmit} className="w-full relative">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="e.g. He is having trouble breathing and holding his chest"
              className="w-full pl-4 pr-12 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-brand-red focus:border-brand-red outline-none bg-gray-50 text-gray-800"
              disabled={isProcessing}
              maxLength={5000}
            />

            <button
              type="submit"
              disabled={isProcessing || !textInput.trim()}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-brand-red text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50"
            >
              <Send size={18} />
            </button>
          </form>
        )}

        {isProcessing && (
          <div className="mt-6 flex items-center text-brand-red">
            <Loader2 className="animate-spin mr-2" />
            Processing your request...
          </div>
        )}

        {transcript && (
          <div className="mt-6 w-full bg-gray-50 p-4 rounded-lg border border-gray-200 text-sm italic text-gray-700 shadow-inner">
            <span className="font-semibold not-italic block mb-1 text-gray-500 text-xs uppercase tracking-wider">
              Reported Condition:
            </span>
            &quot;{transcript}&quot;
          </div>
        )}

        {firstAidResponse && (
          <div className="mt-4 w-full bg-green-50 p-4 rounded-lg border border-green-200 text-sm text-green-800 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-green-500" />
            {firstAidResponse}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 w-full bg-red-50 p-3 rounded-lg border border-red-200 text-sm text-red-600"
          >
            Error: {error}
          </div>
        )}
      </div>

      <audio ref={audioRef} className="hidden" />
    </div>
  );
}
