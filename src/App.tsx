import AppMain from './AppMain.jsx';
import {ResetPage} from './AuthForms.jsx';
import {resetting, startRecovery} from './supabaseClient.js';

// O StrictMode pode remontar o formulário. O link só deve ser consumido uma vez.
const recovery = resetting ? startRecovery() : null;
export default function App() {
  return recovery ? <ResetPage flow={recovery}/> : <AppMain/>;
}
