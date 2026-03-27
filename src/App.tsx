/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, Modality } from "@google/genai";
import { 
  Mic, 
  MicOff, 
  RefreshCw, 
  Copy, 
  Volume2, 
  VolumeX, 
  Check, 
  Sparkles, 
  Languages, 
  Briefcase, 
  MessageSquare, 
  FileText,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';

// Types
type ConversionType = 'professional' | 'casual' | 'summary' | 'translate' | 'formal';

interface ConversionOption {
  id: ConversionType;
  label: string;
  icon: React.ReactNode;
  description: string;
}

const CONVERSION_OPTIONS: ConversionOption[] = [
  { 
    id: 'professional', 
    label: 'Professional', 
    icon: <Briefcase className="w-4 h-4" />, 
    description: 'Convert to a formal business email or message.' 
  },
  { 
    id: 'casual', 
    label: 'Casual', 
    icon: <MessageSquare className="w-4 h-4" />, 
    description: 'Make it sound friendly and relaxed.' 
  },
  { 
    id: 'formal', 
    label: 'Polite', 
    icon: <Sparkles className="w-4 h-4" />, 
    description: 'Add a touch of courtesy and respect.' 
  },
  { 
    id: 'summary', 
    label: 'Summary', 
    icon: <FileText className="w-4 h-4" />, 
    description: 'Condense into key bullet points.' 
  },
  { 
    id: 'translate', 
    label: 'Translate', 
    icon: <Languages className="w-4 h-4" />, 
    description: 'Translate to a selected language.' 
  },
];

export default function App() {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [convertedText, setConvertedText] = useState('');
  const [isConverting, setIsConverting] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [selectedOption, setSelectedOption] = useState<ConversionType>('professional');
  const [targetLanguage, setTargetLanguage] = useState('Spanish');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Initialize Speech Recognition
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;

      recognitionRef.current.onresult = (event: any) => {
        let currentTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          currentTranscript += event.results[i][0].transcript;
        }
        setTranscript(currentTranscript);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsRecording(false);
        setError(`Speech recognition error: ${event.error}`);
      };

      recognitionRef.current.onend = () => {
        setIsRecording(false);
      };
    } else {
      setError('Speech recognition is not supported in this browser.');
    }
  }, []);

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
    } else {
      setTranscript('');
      setConvertedText('');
      setError(null);
      recognitionRef.current?.start();
      setIsRecording(true);
    }
  };

  const handleConvert = async () => {
    if (!transcript) return;

    setIsConverting(true);
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      
      let prompt = '';
      switch (selectedOption) {
        case 'professional':
          prompt = `Convert the following spoken message into a professional, well-structured business email or message. Maintain the original intent but use formal language and proper grammar: "${transcript}"`;
          break;
        case 'casual':
          prompt = `Convert the following spoken message into a casual, friendly text message for a friend. Use natural, conversational language: "${transcript}"`;
          break;
        case 'formal':
          prompt = `Convert the following spoken message into a very polite and respectful version. Use "please", "thank you", and other courteous phrases: "${transcript}"`;
          break;
        case 'summary':
          prompt = `Summarize the following spoken message into a concise list of key points or a short paragraph: "${transcript}"`;
          break;
        case 'translate':
          prompt = `Translate the following spoken message into ${targetLanguage}. Provide only the translation: "${transcript}"`;
          break;
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

      setConvertedText(response.text || 'Failed to convert message.');
    } catch (err) {
      console.error('Conversion error:', err);
      setError('Failed to convert message. Please try again.');
    } finally {
      setIsConverting(false);
    }
  };

  const handleSpeak = async () => {
    if (!convertedText) return;

    setIsSpeaking(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: convertedText }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        const binaryString = atob(base64Audio);
        const len = binaryString.length;
        const bytes = new Float32Array(len / 2);
        const dataView = new DataView(new ArrayBuffer(len));
        for (let i = 0; i < len; i++) {
          dataView.setUint8(i, binaryString.charCodeAt(i));
        }
        
        // PCM 16-bit to Float32
        const pcmData = new Int16Array(dataView.buffer);
        const floatData = new Float32Array(pcmData.length);
        for (let i = 0; i < pcmData.length; i++) {
          floatData[i] = pcmData[i] / 32768.0;
        }

        if (!audioContextRef.current) {
          audioContextRef.current = new AudioContext({ sampleRate: 24000 });
        }

        const buffer = audioContextRef.current.createBuffer(1, floatData.length, 24000);
        buffer.getChannelData(0).set(floatData);

        const source = audioContextRef.current.createBufferSource();
        source.buffer = buffer;
        source.connect(audioContextRef.current.destination);
        source.onended = () => setIsSpeaking(false);
        source.start();
      }
    } catch (err) {
      console.error('Speech error:', err);
      setIsSpeaking(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(convertedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const clearAll = () => {
    setTranscript('');
    setConvertedText('');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#FDFCFB] text-[#1A1A1A] font-sans selection:bg-[#F27D26]/20">
      {/* Header */}
      <header className="max-w-4xl mx-auto px-6 py-12 flex items-center justify-between border-b border-[#1A1A1A]/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#F27D26] rounded-full flex items-center justify-center text-white shadow-lg shadow-[#F27D26]/20">
            <Mic className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight italic font-serif">Vocalize</h1>
        </div>
        <div className="text-xs uppercase tracking-widest font-mono opacity-50">
          AI Voice Converter
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12 space-y-12">
        {/* Recording Section */}
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm uppercase tracking-widest font-mono opacity-50">1. Speak your message</h2>
            {transcript && (
              <button 
                onClick={clearAll}
                className="text-xs flex items-center gap-1 opacity-50 hover:opacity-100 transition-opacity"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>
          
          <div className="relative group">
            <div className={cn(
              "w-full min-h-[160px] p-8 rounded-3xl border-2 transition-all duration-500 flex flex-col items-center justify-center text-center gap-6",
              isRecording 
                ? "border-[#F27D26] bg-[#F27D26]/5 shadow-2xl shadow-[#F27D26]/10" 
                : "border-[#1A1A1A]/10 bg-white hover:border-[#1A1A1A]/20"
            )}>
              <AnimatePresence mode="wait">
                {isRecording ? (
                  <motion.div 
                    key="recording"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="flex flex-col items-center gap-4"
                  >
                    <div className="relative">
                      <motion.div 
                        animate={{ scale: [1, 1.5, 1] }}
                        transition={{ repeat: Infinity, duration: 2 }}
                        className="absolute inset-0 bg-[#F27D26]/20 rounded-full"
                      />
                      <div className="relative w-16 h-16 bg-[#F27D26] rounded-full flex items-center justify-center text-white">
                        <Mic className="w-8 h-8" />
                      </div>
                    </div>
                    <p className="text-lg font-medium text-[#F27D26]">Listening...</p>
                    <p className="text-sm opacity-60 max-w-md italic">"{transcript || 'Start speaking...'}"</p>
                  </motion.div>
                ) : (
                  <motion.div 
                    key="idle"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="flex flex-col items-center gap-4"
                  >
                    <button 
                      onClick={toggleRecording}
                      className="w-16 h-16 bg-[#1A1A1A] rounded-full flex items-center justify-center text-white hover:scale-105 transition-transform shadow-xl"
                    >
                      <Mic className="w-8 h-8" />
                    </button>
                    <p className="text-lg font-medium">Click to start recording</p>
                    <p className="text-sm opacity-40">Your voice will be transcribed in real-time</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
          
          {error && (
            <p className="text-red-500 text-sm text-center font-mono">{error}</p>
          )}
        </section>

        {/* Conversion Section */}
        <AnimatePresence>
          {transcript && !isRecording && (
            <motion.section 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-8"
            >
              <div className="space-y-6">
                <h2 className="text-sm uppercase tracking-widest font-mono opacity-50">2. Choose conversion style</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
                  {CONVERSION_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      onClick={() => setSelectedOption(option.id)}
                      className={cn(
                        "p-4 rounded-2xl border transition-all text-left space-y-2 group",
                        selectedOption === option.id 
                          ? "border-[#F27D26] bg-[#F27D26]/5" 
                          : "border-[#1A1A1A]/10 bg-white hover:border-[#1A1A1A]/30"
                      )}
                    >
                      <div className={cn(
                        "w-8 h-8 rounded-lg flex items-center justify-center transition-colors",
                        selectedOption === option.id ? "bg-[#F27D26] text-white" : "bg-gray-100 text-gray-500 group-hover:bg-gray-200"
                      )}>
                        {option.icon}
                      </div>
                      <div className="font-bold text-sm">{option.label}</div>
                      <div className="text-[10px] leading-tight opacity-50">{option.description}</div>
                    </button>
                  ))}
                </div>

                {selectedOption === 'translate' && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl"
                  >
                    <span className="text-xs font-mono uppercase opacity-50">Target Language:</span>
                    <select 
                      value={targetLanguage}
                      onChange={(e) => setTargetLanguage(e.target.value)}
                      className="bg-transparent border-b border-[#1A1A1A]/20 text-sm font-medium focus:outline-none focus:border-[#F27D26] py-1"
                    >
                      <option>Spanish</option>
                      <option>French</option>
                      <option>German</option>
                      <option>Japanese</option>
                      <option>Chinese</option>
                      <option>Hindi</option>
                      <option>Portuguese</option>
                    </select>
                  </motion.div>
                )}

                <button
                  onClick={handleConvert}
                  disabled={isConverting}
                  className="w-full py-4 bg-[#1A1A1A] text-white rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-[#333] transition-colors disabled:opacity-50"
                >
                  {isConverting ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <Sparkles className="w-5 h-5" />
                  )}
                  {isConverting ? 'Converting...' : 'Convert Message'}
                </button>
              </div>

              {/* Result Area */}
              {convertedText && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm uppercase tracking-widest font-mono opacity-50">3. Result</h2>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={handleSpeak}
                        disabled={isSpeaking}
                        className={cn(
                          "p-2 rounded-full transition-colors",
                          isSpeaking ? "bg-[#F27D26] text-white" : "bg-gray-100 hover:bg-gray-200"
                        )}
                        title="Speak result"
                      >
                        {isSpeaking ? <Volume2 className="w-4 h-4 animate-pulse" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                      <button 
                        onClick={copyToClipboard}
                        className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors"
                        title="Copy to clipboard"
                      >
                        {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="p-8 bg-white border border-[#1A1A1A]/10 rounded-3xl shadow-sm min-h-[120px] relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1 h-full bg-[#F27D26]" />
                    <p className="text-lg leading-relaxed whitespace-pre-wrap">{convertedText}</p>
                  </div>
                </motion.div>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="max-w-4xl mx-auto px-6 py-12 text-center border-t border-[#1A1A1A]/10">
        <p className="text-xs opacity-30 font-mono">
          Powered by Gemini AI & Web Speech API
        </p>
      </footer>
    </div>
  );
}
