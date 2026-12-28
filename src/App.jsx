import React, { useState, useEffect, useRef } from 'react';
import ePub from 'epubjs';
import {
  BookOpen, Plus, Search, Palette, Sun, Moon,
  ChevronLeft, ChevronRight, X, Trash2, Highlighter, List
} from 'lucide-react';

// Six Apple Books-inspired reading themes with Light & Dark adaptive pairs
const THEMES = {
  Original: {
    fontFamily: "'Lora', Georgia, serif",
    lineHeight: '1.6',
    fontSize: '18px',
    light: { bg: '#FFFFFF', text: '#1A1A1A', ui: '#F3F4F6' },
    dark: { bg: '#000000', text: '#E5E5E5', ui: '#1C1C1E' }
  },
  Quiet: {
    fontFamily: "'Lora', Georgia, serif",
    lineHeight: '1.65',
    fontSize: '18px',
    light: { bg: '#F2EFE9', text: '#33312E', ui: '#E6E1D6' },
    dark: { bg: '#1F1E1C', text: '#C7C3BA', ui: '#2C2A27' }
  },
  Paper: {
    fontFamily: "'Merriweather', Georgia, serif",
    lineHeight: '1.7',
    fontSize: '17px',
    light: { bg: '#F8F1E3', text: '#3D352E', ui: '#EFE4CE' },
    dark: { bg: '#26221E', text: '#D6CEC2', ui: '#332E28' }
  },
  Bold: {
    fontFamily: "'Inter', sans-serif",
    lineHeight: '1.55',
    fontSize: '19px',
    fontWeight: '600',
    light: { bg: '#FFFFFF', text: '#000000', ui: '#F3F4F6' },
    dark: { bg: '#121212', text: '#FFFFFF', ui: '#1E1E1E' }
  },
  Calm: {
    fontFamily: "'Inter', sans-serif",
    lineHeight: '1.8',
    fontSize: '18px',
    light: { bg: '#EEF2F0', text: '#2A332E', ui: '#DFE6E2' },
    dark: { bg: '#181F1C', text: '#C2CFC8', ui: '#232D29' }
  },
  Focus: {
    fontFamily: "'Inter', sans-serif",
    lineHeight: '1.9',
    fontSize: '20px',
    light: { bg: '#FAFAFA', text: '#111111', ui: '#EEEEEE' },
    dark: { bg: '#0D0D0D', text: '#F0F0F0', ui: '#1A1A1A' }
  }
};

const HIGHLIGHT_COLORS = [
  { name: 'Yellow', hex: 'rgba(255, 235, 59, 0.45)', solid: '#FDE047' },
  { name: 'Green', hex: 'rgba(76, 175, 80, 0.40)', solid: '#86EFAC' },
  { name: 'Blue', hex: 'rgba(33, 150, 243, 0.40)', solid: '#93C5FD' },
  { name: 'Pink', hex: 'rgba(233, 30, 99, 0.35)', solid: '#F9A8D4' },
  { name: 'Purple', hex: 'rgba(156, 39, 176, 0.35)', solid: '#D8B4FE' }
];

// Simple IndexedDB helper for storing EPUB binary files locally
const dbPromise = new Promise((resolve, reject) => {
  const req = indexedDB.open('LibreReaderDB', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('books', { keyPath: 'id' });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function saveBookToDB(bookObj) {
  const db = await dbPromise;
  return new Promise((res, rej) => {
    const tx = db.transaction('books', 'readwrite');
    tx.objectStore('books').put(bookObj);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

async function getAllBooksFromDB() {
  const db = await dbPromise;
  return new Promise((res, rej) => {
    const tx = db.transaction('books', 'readonly');
    const req = tx.objectStore('books').getAll();
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

async function deleteBookFromDB(id) {
  const db = await dbPromise;
  return new Promise((res, rej) => {
    const tx = db.transaction('books', 'readwrite');
    tx.objectStore('books').delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export default function App() {
  const [books, setBooks] = useState([]);
  const [activeBook, setActiveBook] = useState(null);
  const [themeName, setThemeName] = useState('Original');
  const [isDark, setIsDark] = useState(false);

  // Reader state
  const viewerRef = useRef(null);
  const bookInstanceRef = useRef(null);
  const renditionRef = useRef(null);

  // Modals & Toolbars
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showHighlightsDrawer, setShowHighlightsDrawer] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  // Selection & Highlights state
  const [pendingSelection, setPendingSelection] = useState(null);
  const [highlights, setHighlights] = useState([]);

  useEffect(() => {
    loadLibrary();
  }, []);

  const loadLibrary = async () => {
    const savedBooks = await getAllBooksFromDB();
    setBooks(savedBooks || []);
  };

  // Handle importing an .epub file
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const arrayBuffer = await file.arrayBuffer();
    const tempBook = ePub(arrayBuffer);
    await tempBook.ready;

    const metadata = await tempBook.loaded.metadata;
    let coverUrl = null;
    try {
      const coverBlobUrl = await tempBook.coverUrl();
      if (coverBlobUrl) {
        const res = await fetch(coverBlobUrl);
        const blob = await res.blob();
        coverUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        });
      }
    } catch (_) {}

    const newBook = {
      id: Date.now().toString(),
      title: metadata.title || file.name.replace('.epub', ''),
      author: metadata.creator || 'Unknown Author',
      cover: coverUrl,
      data: arrayBuffer,
      cfi: null
    };

    await saveBookToDB(newBook);
    setBooks((prev) => [...prev, newBook]);
  };

  const handleDeleteBook = async (e, id) => {
    e.stopPropagation();
    await deleteBookFromDB(id);
    setBooks((prev) => prev.filter((b) => b.id !== id));
  };

  // Initialize EPUB rendition when a book is opened
  useEffect(() => {
    if (!activeBook || !viewerRef.current) return;

    const savedHighlights = JSON.parse(localStorage.getItem(`hl_${activeBook.id}`) || '[]');
    setHighlights(savedHighlights);

    const book = ePub(activeBook.data);
    bookInstanceRef.current = book;

    const rendition = book.renderTo(viewerRef.current, {
      width: '100%',
      height: '100%',
      flow: 'paginated',
      manager: 'default'
    });
    renditionRef.current = rendition;

    rendition.display(activeBook.cfi || undefined).then(() => {
      applyThemeToRendition(rendition, themeName, isDark);
      savedHighlights.forEach((hl) => {
        rendition.annotations.add('highlight', hl.cfiRange, {}, null, 'hl', {
          fill: hl.color,
          'fill-opacity': '0.45',
          'mix-blend-mode': 'multiply'
        });
      });
    });

    // Save reading progress on page turn
    rendition.on('relocated', async (location) => {
      const updatedBook = { ...activeBook, cfi: location.start.cfi };
      await saveBookToDB(updatedBook);
      setBooks((prev) => prev.map((b) => (b.id === updatedBook.id ? updatedBook : b)));
    });

    // Listen for text selection inside the EPUB iframe
    rendition.on('selected', (cfiRange, contents) => {
      const text = rendition.getRange(cfiRange).toString().trim();
      if (text) {
        setPendingSelection({ cfiRange, text, contents });
      }
    });

    return () => {
      book.destroy();
    };
  }, [activeBook?.id]);

  // Update theme dynamically
  useEffect(() => {
    if (renditionRef.current) {
      applyThemeToRendition(renditionRef.current, themeName, isDark);
    }
  }, [themeName, isDark]);

  const applyThemeToRendition = (rendition, tName, dark) => {
    const theme = THEMES[tName];
    const mode = dark ? theme.dark : theme.light;

    rendition.themes.default({
      body: {
        background: `${mode.bg} !important`,
        color: `${mode.text} !important`,
        'font-family': `${theme.fontFamily} !important`,
        'line-height': `${theme.lineHeight} !important`,
        'font-size': `${theme.fontSize} !important`,
        'font-weight': `${theme.fontWeight || '400'} !important`,
        padding: '0 16px !important'
      },
      'p, div, span, h1, h2, h3': {
        color: `${mode.text} !important`,
        'font-family': `${theme.fontFamily} !important`
      }
    });
  };

  // Add highlight with chosen color
  const confirmHighlight = (colorObj) => {
    if (!pendingSelection || !renditionRef.current) return;
    const { cfiRange, text, contents } = pendingSelection;

    renditionRef.current.annotations.add('highlight', cfiRange, {}, null, 'hl', {
      fill: colorObj.solid,
      'fill-opacity': '0.45'
    });

    const newHl = {
      id: Date.now().toString(),
      cfiRange,
      text,
      color: colorObj.solid,
      colorName: colorObj.name
    };

    const updated = [...highlights, newHl];
    setHighlights(updated);
    localStorage.setItem(`hl_${activeBook.id}`, JSON.stringify(updated));

    contents.window.getSelection().removeAllRanges();
    setPendingSelection(null);
  };

  const removeHighlight = (hl) => {
    if (renditionRef.current) {
      renditionRef.current.annotations.remove(hl.cfiRange, 'highlight');
    }
    const updated = highlights.filter((item) => item.id !== hl.id);
    setHighlights(updated);
    localStorage.setItem(`hl_${activeBook.id}`, JSON.stringify(updated));
  };

  // Full-book text search across all spine chapters
  const executeBookSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim() || !bookInstanceRef.current) return;

    setIsSearching(true);
    setSearchResults([]);
    const book = bookInstanceRef.current;

    const results = await Promise.all(
      book.spine.spineItems.map((item) =>
        item
          .load(book.load.bind(book))
          .then(item.find.bind(item, searchQuery.trim()))
          .finally(item.unload.bind(item))
      )
    );

    setSearchResults([].concat(...results));
    setIsSearching(false);
  };

  const activeModeColors = isDark ? THEMES[themeName].dark : THEMES[themeName].light;

  // ==================== BOOKSHELF GRID VIEW ====================
  if (!activeBook) {
    return (
      <div className="h-screen w-screen flex flex-col bg-neutral-950 text-white">
        <header className="px-5 py-4 flex items-center justify-between border-b border-neutral-800 bg-neutral-900">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-amber-400" />
            <h1 className="text-xl font-bold tracking-tight">LibreReader</h1>
          </div>
          <label className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-black font-semibold px-3.5 py-2 rounded-full text-sm cursor-pointer transition">
            <Plus className="w-4 h-4" />
            <span>Add EPUB</span>
            <input type="file" accept=".epub" onChange={handleFileUpload} className="hidden" />
          </label>
        </header>

        <main className="flex-1 overflow-y-auto p-5">
          {books.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-neutral-400 px-6">
              <BookOpen className="w-14 h-14 mb-3 opacity-30" />
              <p className="text-lg font-medium text-neutral-200">Your bookshelf is empty</p>
              <p className="text-sm mt-1">Tap "Add EPUB" in the top corner to import a book.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
              {books.map((book) => (
                <div
                  key={book.id}
                  onClick={() => setActiveBook(book)}
                  className="group relative flex flex-col cursor-pointer"
                >
                  <div className="aspect-[2/3] w-full rounded-lg overflow-hidden bg-neutral-800 shadow-lg border border-neutral-700/60 relative">
                    {book.cover ? (
                      <img src={book.cover} alt={book.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full p-4 flex flex-col justify-between bg-gradient-to-br from-neutral-800 to-neutral-900">
                        <span className="text-xs uppercase tracking-wider text-amber-400 font-semibold">EPUB</span>
                        <p className="font-serif font-bold text-base line-clamp-4 text-neutral-100">{book.title}</p>
                        <p className="text-xs text-neutral-400 truncate">{book.author}</p>
                      </div>
                    )}
                    <button
                      onClick={(e) => handleDeleteBook(e, book.id)}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-red-400 hover:bg-red-600 hover:text-white transition"
                      title="Delete book"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <h2 className="mt-2 text-sm font-semibold text-neutral-100 line-clamp-1">{book.title}</h2>
                  <p className="text-xs text-neutral-400 line-clamp-1">{book.author}</p>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    );
  }

  // ==================== READER VIEW ====================
  return (
    <div
      className="h-screen w-screen flex flex-col transition-colors duration-200"
      style={{ backgroundColor: activeModeColors.bg, color: activeModeColors.text }}
    >
      {/* Top Bar */}
      <header
        className="px-3 py-2.5 flex items-center justify-between border-b border-black/10 z-20"
        style={{ backgroundColor: activeModeColors.ui }}
      >
        <button
          onClick={() => setActiveBook(null)}
          className="flex items-center gap-1 text-sm font-medium px-2 py-1 rounded-lg hover:bg-black/10"
        >
          <ChevronLeft className="w-5 h-5" />
          <span>Shelf</span>
        </button>

        <span className="text-xs font-semibold truncate max-w-[35%] opacity-80">
          {activeBook.title}
        </span>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowSearchModal(true)}
            className="p-2 rounded-lg hover:bg-black/10"
            title="Search in book"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowHighlightsDrawer(true)}
            className="p-2 rounded-lg hover:bg-black/10"
            title="Saved Highlights"
          >
            <List className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowThemeMenu(!showThemeMenu)}
            className="p-2 rounded-lg hover:bg-black/10"
            title="Reading Themes"
          >
            <Palette className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Theme Picker Popover */}
      {showThemeMenu && (
        <div
          className="p-4 border-b border-black/10 shadow-xl z-30 space-y-4"
          style={{ backgroundColor: activeModeColors.ui }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-70">Appearance</span>
            <button
              onClick={() => setIsDark(!isDark)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border border-current/20"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {Object.keys(THEMES).map((name) => {
              const t = THEMES[name];
              const preview = isDark ? t.dark : t.light;
              const selected = themeName === name;
              return (
                <button
                  key={name}
                  onClick={() => setThemeName(name)}
                  style={{
                    backgroundColor: preview.bg,
                    color: preview.text,
                    fontFamily: t.fontFamily
                  }}
                  className={`py-2.5 px-2 rounded-xl border text-center transition ${
                    selected ? 'ring-2 ring-amber-500 border-amber-500' : 'border-black/15'
                  }`}
                >
                  <div className="text-base font-bold">Aa</div>
                  <div className="text-[11px] mt-0.5 opacity-85">{name}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Text Highlight Floating Action Bar */}
      {pendingSelection && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 bg-neutral-900 text-white px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-3 border border-neutral-700">
          <Highlighter className="w-4 h-4 text-amber-400 shrink-0" />
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c.name}
              onClick={() => confirmHighlight(c)}
              style={{ backgroundColor: c.solid }}
              className="w-6 h-6 rounded-full border border-white/40 hover:scale-110 transition"
              title={c.name}
            />
          ))}
          <button
            onClick={() => setPendingSelection(null)}
            className="ml-1 text-neutral-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* EPUB Viewport */}
      <div className="flex-1 relative overflow-hidden">
        <div ref={viewerRef} className="w-full h-full" />
      </div>

      {/* Bottom Page Navigation Controls */}
      <footer
        className="px-4 py-2 flex items-center justify-between border-t border-black/10 z-20"
        style={{ backgroundColor: activeModeColors.ui }}
      >
        <button
          onClick={() => renditionRef.current?.prev()}
          className="flex items-center gap-1 px-4 py-1.5 rounded-lg font-medium text-sm hover:bg-black/10"
        >
          <ChevronLeft className="w-5 h-5" />
          <span>Prev</span>
        </button>
        <span className="text-xs opacity-60">{themeName} • {isDark ? 'Dark' : 'Light'}</span>
        <button
          onClick={() => renditionRef.current?.next()}
          className="flex items-center gap-1 px-4 py-1.5 rounded-lg font-medium text-sm hover:bg-black/10"
        >
          <span>Next</span>
          <ChevronRight className="w-5 h-5" />
        </button>
      </footer>

      {/* In-Book Search Modal */}
      {showSearchModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4">
          <div className="bg-neutral-900 text-white w-full max-w-lg rounded-2xl p-4 max-h-[80vh] flex flex-col border border-neutral-700">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="font-bold">Search in Book</h3>
              <button onClick={() => setShowSearchModal(false)}>
                <X className="w-5 h-5 text-neutral-400" />
              </button>
            </div>
            <form onSubmit={executeBookSearch} className="flex gap-2 my-3">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter word or phrase..."
                className="flex-1 bg-neutral-800 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                autoFocus
              />
              <button
                type="submit"
                className="bg-amber-500 text-black font-semibold px-4 py-2 rounded-lg text-sm"
              >
                Search
              </button>
            </form>
            <div className="flex-1 overflow-y-auto space-y-2">
              {isSearching && <p className="text-sm text-neutral-400 text-center py-6">Searching chapters...</p>}
              {!isSearching && searchResults.length === 0 && searchQuery && (
                <p className="text-sm text-neutral-400 text-center py-6">No matches found.</p>
              )}
              {searchResults.map((res, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    renditionRef.current?.display(res.cfi);
                    setShowSearchModal(false);
                  }}
                  className="w-full text-left p-3 rounded-lg bg-neutral-800/70 hover:bg-neutral-800 text-xs leading-relaxed"
                >
                  "...{res.excerpt.trim()}..."
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Saved Highlights Drawer */}
      {showHighlightsDrawer && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4">
          <div className="bg-neutral-900 text-white w-full max-w-lg rounded-2xl p-4 max-h-[80vh] flex flex-col border border-neutral-700">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="font-bold">Highlights ({highlights.length})</h3>
              <button onClick={() => setShowHighlightsDrawer(false)}>
                <X className="w-5 h-5 text-neutral-400" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2.5 mt-3">
              {highlights.length === 0 ? (
                <p className="text-sm text-neutral-400 text-center py-6">
                  Select any text while reading to highlight it.
                </p>
              ) : (
                highlights.map((hl) => (
                  <div
                    key={hl.id}
                    className="p-3 rounded-lg bg-neutral-800 flex items-start justify-between gap-3"
                  >
                    <button
                      onClick={() => {
                        renditionRef.current?.display(hl.cfiRange);
                        setShowHighlightsDrawer(false);
                      }}
                      className="text-left flex-1"
                    >
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-full mr-2"
                        style={{ backgroundColor: hl.color }}
                      />
                      <span className="text-xs text-neutral-200">"{hl.text}"</span>
                    </button>
                    <button
                      onClick={() => removeHighlight(hl)}
                      className="text-neutral-500 hover:text-red-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
