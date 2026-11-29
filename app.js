import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Configuração do seu projeto Firebase
const firebaseConfig = {
  apiKey: "AIzaSyCZElrSz7ZDf5KMUOOXNPPvOakkaIgeeTI",
  authDomain: "app-bimestre.firebaseapp.com",
  projectId: "app-bimestre",
  storageBucket: "app-bimestre.firebasestorage.app",
  messagingSenderId: "264601957823",
  appId: "1:264601957823:web:412843aa706d12853e5d0a"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const itemsCollection = collection(db, "bimestre_posts");

// Chave da API do TMDB (Substitua pela sua chave se ainda não trocou)
const TMDB_API_KEY = '294f204f9f47a92f454e26a6a84b13da';

const tabTitles = {
  watchlist: '🎯 Quero Assistir',
  watched: '✅ Já Assistidos',
  recs: '💡 Caixa de Indicações',
  trivia: '🧠 Curiosidades & Teorias'
};

let currentTab = 'watchlist';
let profileFilter = 'ALL'; // 'ALL' ou o nome do perfil selecionado
let items = [];
let selectedMedia = null;
let searchTimeout = null;

// --- GERENCIAMENTO DE USUÁRIOS ---
let localUsers = JSON.parse(localStorage.getItem('bimestre_users')) || ['Willian'];
let activeUser = localStorage.getItem('bimestre_active_user') || 'Willian';

const userSelect = document.getElementById('currentUser');
const profileFilterBar = document.getElementById('profileFilterBar');

// Junta os nomes salvos no aparelho + nomes de quem já postou no Firebase
function getAllKnownProfiles() {
  const fromPosts = items.map(i => i.author).filter(Boolean);
  return Array.from(new Set([...localUsers, ...fromPosts]));
}

function renderUserSelect() {
  const allProfiles = getAllKnownProfiles();
  userSelect.innerHTML = '';

  allProfiles.forEach(user => {
    const opt = document.createElement('option');
    opt.value = user;
    opt.textContent = user;
    if (user === activeUser) opt.selected = true;
    userSelect.appendChild(opt);
  });

  const addOpt = document.createElement('option');
  addOpt.value = '__NEW__';
  addOpt.textContent = '+ Outra pessoa...';
  userSelect.appendChild(addOpt);
}

function renderProfileFilters() {
  const allProfiles = getAllKnownProfiles();
  profileFilterBar.innerHTML = '';

  const options = [{ label: '👥 Todos', value: 'ALL' }];
  allProfiles.forEach(name => {
    options.push({ label: `👤 ${name}`, value: name });
  });

  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = `filter-chip ${profileFilter === opt.value ? 'active' : ''}`;
    btn.textContent = opt.label;
    btn.addEventListener('click', () => {
      profileFilter = opt.value;
      renderProfileFilters();
      renderCards();
    });
    profileFilterBar.appendChild(btn);
  });
}

userSelect.addEventListener('change', () => {
  if (userSelect.value === '__NEW__') {
    const newName = prompt('Digite seu nome ou apelido para postar:');
    if (newName && newName.trim() !== '') {
      const formattedName = newName.trim();
      if (!localUsers.includes(formattedName)) {
        localUsers.push(formattedName);
        localStorage.setItem('bimestre_users', JSON.stringify(localUsers));
      }
      activeUser = formattedName;
      localStorage.setItem('bimestre_active_user', activeUser);
    }
    renderUserSelect();
    renderProfileFilters();
  } else {
    activeUser = userSelect.value;
    localStorage.setItem('bimestre_active_user', activeUser);
  }
});

// --- ELEMENTOS DA TELA ---
const cardsList = document.getElementById('cardsList');
const tabTitle = document.getElementById('tabTitle');
const navButtons = document.querySelectorAll('.nav-btn');
const btnAdd = document.getElementById('btnAdd');

const titleInput = document.getElementById('itemTitle');
const categoryInput = document.getElementById('itemCategory');
const suggestionsBox = document.getElementById('suggestionsBox');
const selectedPreview = document.getElementById('selectedPreview');

// --- SINCRONIZAÇÃO EM TEMPO REAL COM O FIREBASE ---
const q = query(itemsCollection, orderBy("createdAt", "desc"));

onSnapshot(q, (snapshot) => {
  items = snapshot.docs.map(docSnap => ({
    id: docSnap.id,
    ...docSnap.data()
  }));
  renderUserSelect();
  renderProfileFilters();
  renderCards();
}, (error) => {
  console.error("Erro ao conectar no Firestore:", error);
  cardsList.innerHTML = `<p style="color: #ff6b6b; text-align: center; margin-top: 24px;">Erro de permissão no Firebase. Verifique se o Firestore está no modo de teste.</p>`;
});

function renderCards() {
  tabTitle.textContent = tabTitles[currentTab];
  cardsList.innerHTML = '';

  const filtered = items.filter(item => {
    const matchesTab = item.tab === currentTab;
    const matchesProfile = profileFilter === 'ALL' || item.author === profileFilter;
    return matchesTab && matchesProfile;
  });

  if (filtered.length === 0) {
    const emptyMsg = profileFilter === 'ALL'
      ? 'Nenhum item aqui ainda. Adicione o primeiro acima!'
      : `Nenhum item de ${profileFilter} nesta aba ainda.`;
    cardsList.innerHTML = `<p style="color: var(--muted); text-align: center; margin-top: 24px;">${emptyMsg}</p>`;
    return;
  }

  filtered.forEach(item => {
    const card = document.createElement('div');
    card.className = 'item-card';

    const posterHtml = item.poster 
      ? `<img src="${item.poster}" alt="${item.title}" class="card-poster">` 
      : '';

    const metaHtml = item.meta 
      ? `<div class="item-meta">${item.meta}</div>` 
      : '';

    const moveButton = currentTab === 'watchlist' 
      ? `<button class="btn-small" onclick="markAsWatched('${item.id}')">✅ Já assisti</button>` 
      : '';

    card.innerHTML = `
      ${posterHtml}
      <div class="card-body">
        <div class="card-top">
          <span class="badge">${item.category}</span>
          <span class="author-tag">Por ${item.author}</span>
        </div>
        <div class="item-title">${item.title}</div>
        ${metaHtml}
        ${item.note ? `<div class="item-note">${item.note}</div>` : ''}
        <div class="card-actions">
          ${moveButton}
          <button class="btn-small" onclick="deleteItem('${item.id}')">🗑️ Remover</button>
        </div>
      </div>
    `;
    cardsList.appendChild(card);
  });
}

// --- FUNÇÕES INDIVIDUAIS DE BUSCA NAS APIS ---

async function searchJikan(queryText) {
  const res = await fetch(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(queryText)}&limit=5`);
  const data = await res.json();
  return (data.data || []).map(anime => {
    const year = anime.year || (anime.aired?.from ? anime.aired.from.slice(0, 4) : '');
    const eps = anime.episodes ? `${anime.episodes} eps` : '';
    const genre = anime.genres?.[0]?.name || '';
    return {
      title: anime.title,
      poster: anime.images?.jpg?.image_url || '',
      meta: [year, eps, genre, 'MAL'].filter(Boolean).join(' • ')
    };
  });
}

async function searchTMDB(queryText, category) {
  const endpoint = category === 'Filme' ? 'movie' : 'tv';
  const res = await fetch(`https://api.themoviedb.org/3/search/${endpoint}?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(queryText)}&language=pt-BR`);
  if (!res.ok) return [];
  const data = await res.json();

  let list = data.results || [];

  if (category === 'Anime') {
    list = list.filter(item => (item.genre_ids || []).includes(16) && item.original_language === 'ja');
  } else if (category === 'Desenho') {
    list = list.filter(item => (item.genre_ids || []).includes(16) && item.original_language !== 'ja');
  } else if (category === 'Série') {
    list = list.filter(item => !(item.genre_ids || []).includes(16));
  }

  return list.slice(0, 5).map(item => {
    const rawDate = item.release_date || item.first_air_date || '';
    const year = rawDate ? rawDate.slice(0, 4) : '';
    const score = item.vote_average ? `★ ${item.vote_average.toFixed(1)}` : '';
    return {
      title: item.title || item.name,
      poster: item.poster_path ? `https://image.tmdb.org/t/p/w200${item.poster_path}` : '',
      meta: [year, score, 'TMDB'].filter(Boolean).join(' • ')
    };
  });
}

async function searchTVMaze(queryText, onlyAnimation) {
  const res = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(queryText)}`);
  const data = await res.json();
  return data
    .filter(entry => onlyAnimation ? entry.show.type === 'Animation' : entry.show.type !== 'Animation')
    .slice(0, 4)
    .map(entry => {
      const show = entry.show;
      const year = show.premiered ? show.premiered.slice(0, 4) : '';
      const genres = show.genres?.slice(0, 2).join('/') || '';
      return {
        title: show.name,
        poster: show.image?.medium || '',
        meta: [year, genres, 'TVMaze'].filter(Boolean).join(' • ')
      };
    });
}

async function searchITunesMovies(queryText) {
  const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(queryText)}&media=movie&entity=movie&limit=4&country=br`);
  const data = await res.json();
  return (data.results || []).map(movie => {
    const year = movie.releaseDate ? movie.releaseDate.slice(0, 4) : '';
    const genre = movie.primaryGenreName || '';
    const highResPoster = movie.artworkUrl100 ? movie.artworkUrl100.replace('100x100bb', '400x400bb') : '';
    return {
      title: movie.trackName,
      poster: highResPoster,
      meta: [year, genre, 'iTunes'].filter(Boolean).join(' • ')
    };
  });
}

async function fetchSuggestions(queryText, category) {
  if (queryText.length < 3) {
    suggestionsBox.classList.add('hidden');
    return;
  }

  suggestionsBox.innerHTML = `<div class="suggestion-item"><span class="suggestion-meta">Buscando em múltiplas bases (${category})...</span></div>`;
  suggestionsBox.classList.remove('hidden');

  let searches = [];

  if (category === 'Anime') {
    searches = [searchJikan(queryText), searchTMDB(queryText, 'Anime')];
  } else if (category === 'Filme') {
    searches = [searchTMDB(queryText, 'Filme'), searchITunesMovies(queryText)];
  } else if (category === 'Série') {
    searches = [searchTMDB(queryText, 'Série'), searchTVMaze(queryText, false)];
  } else if (category === 'Desenho') {
    searches = [searchTMDB(queryText, 'Desenho'), searchTVMaze(queryText, true)];
  }

  const settled = await Promise.allSettled(searches);
  let combined = [];

  settled.forEach(result => {
    if (result.status === 'fulfilled' && Array.isArray(result.value)) {
      combined = combined.concat(result.value);
    }
  });

  const uniqueResults = [];
  const seenTitles = new Set();

  combined.forEach(item => {
    const key = item.title.toLowerCase().trim();
    if (!seenTitles.has(key)) {
      seenTitles.add(key);
      uniqueResults.push(item);
    }
  });

  if (uniqueResults.length === 0) {
    suggestionsBox.innerHTML = `<div class="suggestion-item"><span class="suggestion-meta">Nenhum resultado encontrado. Você ainda pode adicionar manualmente!</span></div>`;
    return;
  }

  suggestionsBox.innerHTML = '';
  uniqueResults.slice(0, 7).forEach(item => {
    const div = document.createElement('div');
    div.className = 'suggestion-item';
    div.innerHTML = `
      <img src="${item.poster || 'https://via.placeholder.com/36x50?text=?'}" alt="">
      <div class="suggestion-info">
        <div class="suggestion-title">${item.title}</div>
        <div class="suggestion-meta">${item.meta || 'Sem detalhes'}</div>
      </div>
    `;
    div.addEventListener('click', () => selectSuggestion(item));
    suggestionsBox.appendChild(div);
  });
}

function selectSuggestion(item) {
  selectedMedia = item;
  titleInput.value = item.title;
  suggestionsBox.classList.add('hidden');

  selectedPreview.innerHTML = `
    <span>🖼️ Capa selecionada (${item.meta || 'Catálogo'})</span>
    <button class="clear-selection" onclick="clearSelection()">✖</button>
  `;
  selectedPreview.classList.remove('hidden');
}

window.clearSelection = function() {
  selectedMedia = null;
  selectedPreview.classList.add('hidden');
};

titleInput.addEventListener('input', () => {
  clearTimeout(searchTimeout);
  const queryText = titleInput.value.trim();
  const category = categoryInput.value;

  if (queryText.length < 3) {
    suggestionsBox.classList.add('hidden');
    return;
  }

  searchTimeout = setTimeout(() => {
    fetchSuggestions(queryText, category);
  }, 400);
});

categoryInput.addEventListener('change', () => {
  clearSelection();
  const queryText = titleInput.value.trim();
  if (queryText.length >= 3) {
    fetchSuggestions(queryText, categoryInput.value);
  }
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.autocomplete-wrapper')) {
    suggestionsBox.classList.add('hidden');
  }
});

// --- SALVAR NO FIREBASE FIRESTORE ---
btnAdd.addEventListener('click', async () => {
  const noteInput = document.getElementById('itemNote');
  const title = titleInput.value.trim();
  if (!title) return;

  btnAdd.disabled = true;
  btnAdd.textContent = '...';

  try {
    await addDoc(itemsCollection, {
      tab: currentTab,
      title: title,
      category: categoryInput.value,
      poster: selectedMedia ? selectedMedia.poster : '',
      meta: selectedMedia ? selectedMedia.meta : '',
      note: noteInput.value.trim(),
      author: activeUser,
      createdAt: Date.now()
    });

    titleInput.value = '';
    noteInput.value = '';
    clearSelection();
  } catch (err) {
    alert('Erro ao salvar na nuvem: ' + err.message);
  } finally {
    btnAdd.disabled = false;
    btnAdd.textContent = '+ Add';
  }
});

// Mover para Assistidos (se o card for de outra pessoa, copia para o seu perfil sem apagar o dela)
window.markAsWatched = async function(id) {
  const item = items.find(i => i.id === id);
  if (!item) return;

  try {
    if (item.author === activeUser) {
      await updateDoc(doc(db, "bimestre_posts", id), {
        tab: 'watched'
      });
    } else {
      await addDoc(itemsCollection, {
        tab: 'watched',
        title: item.title,
        category: item.category,
        poster: item.poster || '',
        meta: item.meta || '',
        note: item.note || '',
        author: activeUser,
        createdAt: Date.now()
      });
    }
  } catch (err) {
    alert('Erro ao atualizar: ' + err.message);
  }
};

// Remover item da nuvem
window.deleteItem = async function(id) {
  try {
    await deleteDoc(doc(db, "bimestre_posts", id));
  } catch (err) {
    alert('Erro ao remover: ' + err.message);
  }
};

navButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    navButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentTab = btn.dataset.tab;
    renderCards();
  });
});

renderUserSelect();
renderProfileFilters();