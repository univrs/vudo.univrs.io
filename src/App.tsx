import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Navigation } from './components/shared/Navigation';
import { Landing } from './pages/Landing';
import { Editor } from './pages/Editor';
import { Learn } from './pages/learn/Learn';
import { CRDT } from './pages/learn/CRDT';
import { ThermodynamicEconomics } from './pages/learn/ThermodynamicEconomics';
import { SpiritArchitecture } from './pages/learn/SpiritArchitecture';
import { Demos } from './pages/demos/Demos';
import { GameOfLife } from './pages/demos/game-of-life/GameOfLife';
import { Play } from './pages/play/Play';
import { PlayEditor } from './pages/play/PlayEditor';

export default function App() {
  return (
      <BrowserRouter>
        <Navigation />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/editor" element={<Editor />} />
          {/* Interactive demos - these stay on vudo.univrs.io */}
          <Route path="/learn" element={<Learn />} />
          <Route path="/learn/crdt" element={<CRDT />} />
          <Route path="/learn/thermodynamic-economics" element={<ThermodynamicEconomics />} />
          <Route path="/learn/spirit-architecture" element={<SpiritArchitecture />} />
          <Route path="/demos" element={<Demos />} />
          <Route path="/demos/game-of-life" element={<GameOfLife />} />
          {/* Published Spirits from a DOLOS node, verified in the browser (RFC 0004 D4c) */}
          <Route path="/play" element={<Play />} />
          <Route path="/play/editor" element={<PlayEditor />} />
          <Route path="/play/:hash" element={<Play />} />
          <Route path="/play/:author/:spec" element={<Play />} />
        </Routes>
      </BrowserRouter>
  );
}
