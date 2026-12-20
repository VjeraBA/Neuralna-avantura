import { useEffect, useRef } from 'react';
import {
  NeuralLabScene,
  type Lab3DNetworkSnapshot,
  type LabCameraPreset,
  type SelectedNeuronInfo,
} from '../three/NeuralLabScene';

interface NeuralLabCanvasProps {
  network: Lab3DNetworkSnapshot;
  cameraPreset: LabCameraPreset;
  reducedMotion: boolean;
  paused?: boolean;
  onSelectNeuron?: (info: SelectedNeuronInfo | null) => void;
}

/**
 * Isolated WebGL canvas wrapper. Mounts Three.js exactly once and propagates
 * updates via refs so React re-renders never tear down the 3D scene.
 */
export function NeuralLabCanvas({
  network,
  cameraPreset,
  reducedMotion,
  paused = false,
  onSelectNeuron,
}: NeuralLabCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<NeuralLabScene | null>(null);
  const onSelectRef = useRef(onSelectNeuron);
  onSelectRef.current = onSelectNeuron;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const lab = new NeuralLabScene(el, {
      initialPreset: cameraPreset,
      onSelectNeuron: (info) => onSelectRef.current?.(info),
    });
    sceneRef.current = lab;
    lab.setReducedMotion(reducedMotion);
    lab.setPaused(paused);
    lab.updateNetwork(network);

    return () => {
      lab.dispose();
      sceneRef.current = null;
    };
    // Mount once intentionally; updates flow through dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.updateNetwork(network);
  }, [network]);

  useEffect(() => {
    sceneRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    sceneRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    sceneRef.current?.setPaused(paused);
  }, [paused]);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 z-0 h-screen w-screen overflow-hidden bg-[#050a18]"
      aria-label="Interaktivni 3D laboratorij neuronskih mreža"
    />
  );
}
