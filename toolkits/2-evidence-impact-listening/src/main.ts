import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import NeedsHttps from './components/NeedsHttps.svelte';

// Without HTTPS the page could be changed on its way here, so it cannot promise to keep files private.
mount(isSecureContext ? App : NeedsHttps, { target: document.getElementById('app')! });
