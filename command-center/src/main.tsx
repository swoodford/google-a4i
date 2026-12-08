import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {bootstrapLiveDataset} from './services/api';

const root = createRoot(document.getElementById('root')!);
root.render(
  <div style={{padding: 32, fontFamily: 'system-ui, sans-serif', color: '#475569'}}>
    Loading live Mississippi Part C data from BigQuery…
  </div>
);
bootstrapLiveDataset().finally(() => root.render(<App />));
