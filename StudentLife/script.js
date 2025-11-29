(function () {
    "use strict";

    /* ================== CONSTANTES / STORAGE ================== */

    const STORAGE_ACCOUNTS = "studentlife_accounts_v1";
    const STORAGE_USER_PREFIX = "studentlife_user_v1_";

    let accounts = [];
    let currentAccount = null;
    let currentUserData = null;

    // usado em uploads
    let activeProjectFolderId = null;
    let openFolderId = null;
    let openMediaType = "images"; // "images" | "videos"

    /* ================== HELPERS ================== */

    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

    const uid = () =>
        Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

    function loadJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            return parsed ?? fallback;
        } catch (e) {
            console.error("Erro ao ler JSON do storage", key, e);
            return fallback;
        }
    }

    function saveJSON(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (e) {
            console.error("Erro ao salvar JSON no storage", key, e);
        }
    }

    function formatBytes(bytes) {
        if (!bytes && bytes !== 0) return "";
        const kb = bytes / 1024;
        if (kb < 1024) return kb.toFixed(1) + " KB";
        return (kb / 1024).toFixed(1) + " MB";
    }

    function getFileExtension(name) {
        const dot = name.lastIndexOf(".");
        if (dot === -1) return "";
        return name.slice(dot + 1).toLowerCase();
    }

    function formatDateDisplay(iso) {
        if (!iso) return "";
        if (iso.includes("/")) return iso; // já está dd/mm/aaaa
        const parts = iso.split("-");
        if (parts.length !== 3) return iso;
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    function readFileAsDataURL(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    /* ================== DATA MODEL ================== */

    function loadAccounts() {
        const arr = loadJSON(STORAGE_ACCOUNTS, []);
        return Array.isArray(arr) ? arr : [];
    }

    function saveAccounts() {
        saveJSON(STORAGE_ACCOUNTS, accounts);
    }

    function getUserStorageKey(username) {
        return STORAGE_USER_PREFIX + username.toLowerCase();
    }

    function getDefaultSchedule() {
        return [
            {
                id: uid(),
                date: "2025-10-11",
                type: "Trabalho / Entrega",
                description: "Entrega trabalho de Redes",
                subject: "Redes de Computadores",
            },
            {
                id: uid(),
                date: "2025-10-14",
                type: "Prova",
                description: "Prova de Cálculo (Cálculo II)",
                subject: "Cálculo II",
            },
            {
                id: uid(),
                date: "2025-10-19",
                type: "Apresentação",
                description: "Seminário de IA (Inteligência Artificial)",
                subject: "Inteligência Artificial",
            },
            {
                id: uid(),
                date: "2025-11-27",
                type: "Trabalho / Entrega",
                description: "Entrega da Interface do Trabalho de IHM",
                subject: "IHM",
            },
        ];
    }

    function createDefaultUserData(opts = {}) {
        const {
            name = "",
            lastname = "",
            email = "",
            course = "Engenharia da Computação",
            level = 8,
        } = opts;

        return {
            profile: {
                name,
                lastname,
                email,
                phone: "",
                address: "",
                course,
                level,
            },
            subjects: [], // {id, name}
            notes: [], // {id, text, done}
            schedule: getDefaultSchedule(), // {id, date, type, description, subject}
            projects: {
                folders: [], // {id, name}
                files: [], // {id, name, size, type, folderId, dataUrl?, addedAt}
            },
            media: {
                images: [], // {id, name, size, type, dataUrl}
                videos: [], // {id, name, size, type, dataUrl?}
            },
            theme: "light",
        };
    }

    function loadUserData(account) {
        const raw = loadJSON(account.storageKey, null);
        if (!raw) {
            // se nunca logou, cria default
            return createDefaultUserData({
                email: account.email,
            });
        }

        // garante campos que talvez não existam ainda
        raw.profile = raw.profile || {};
        raw.subjects = raw.subjects || [];
        raw.notes = raw.notes || [];
        raw.schedule = raw.schedule || getDefaultSchedule();
        raw.projects = raw.projects || { folders: [], files: [] };
        raw.projects.folders = raw.projects.folders || [];
        raw.projects.files = raw.projects.files || [];
        raw.media = raw.media || { images: [], videos: [] };
        raw.media.images = raw.media.images || [];
        raw.media.videos = raw.media.videos || [];
        raw.theme = raw.theme || "light";

        return raw;
    }

    function saveUserData() {
        if (!currentAccount || !currentUserData) return;
        saveJSON(currentAccount.storageKey, currentUserData);
    }

    /* ================== VIEWS / SCREENS ================== */

    function showView(viewId) {
        $$(".view").forEach((v) => v.classList.remove("active"));
        const el = document.getElementById(viewId);
        if (el) el.classList.add("active");
    }

    function showScreen(screenName) {
        $$(".screen").forEach((s) => s.classList.remove("active"));
        const el = document.getElementById(`screen-${screenName}`);
        if (el) el.classList.add("active");
        setActiveNav(screenName);
    }

    function setActiveNav(screenName) {
        $$(".nav-link[data-screen]").forEach((btn) => {
            if (btn.dataset.screen === screenName) btn.classList.add("active");
            else btn.classList.remove("active");
        });
    }

    function closeMobileMenu() {
        const menu = $("#mobile-menu");
        if (menu) menu.classList.remove("open");
    }

    /* ================== THEME ================== */

    function applyUserTheme() {
        const theme =
            (currentUserData && currentUserData.theme) ||
            document.body.dataset.theme ||
            "light";
        document.body.dataset.theme = theme === "dark" ? "dark" : "light";
    }

    function toggleTheme() {
        const newTheme =
            document.body.dataset.theme === "dark" ? "light" : "dark";
        document.body.dataset.theme = newTheme;
        if (currentUserData) {
            currentUserData.theme = newTheme;
            saveUserData();
        }
    }

    /* ================== RENDER GERAL ================== */

    function renderDashboard() {
        if (!currentUserData) return;

        const profile = currentUserData.profile || {};
        const welcomeTitle = $("#welcome-title");
        if (welcomeTitle) {
            const nome = profile.name || "Estudante";
            welcomeTitle.textContent = `Bem-vindo, ${nome}!`;
        }

        const courseName = $("#course-name");
        const courseLevel = $("#course-level");
        if (courseName) courseName.textContent = profile.course || "";
        if (courseLevel)
            courseLevel.textContent = `Nível ${profile.level || ""}`;

        renderDashboardSubjects();
        renderDashboardRecentProjects();
        renderDashboardScheduleMini();
    }

    function renderDashboardSubjects() {
        const list = $("#subject-list");
        if (!list || !currentUserData) return;

        list.innerHTML = "";
        const subjects = currentUserData.subjects || [];

        // se não tiver nenhuma matéria, pelo menos mostra 3 barras “fantasma”
        const count = subjects.length || 3;
        for (let i = 0; i < count; i++) {
            const li = document.createElement("li");
            list.appendChild(li);
        }
    }

    function renderDashboardRecentProjects() {
        const list = $("#recent-projects-list");
        if (!list || !currentUserData) return;
        list.innerHTML = "";

        const files = [...(currentUserData.projects.files || [])].sort(
            (a, b) => (b.addedAt || 0) - (a.addedAt || 0)
        );

        const top = files.slice(0, 3);

        if (!top.length) {
            const li = document.createElement("li");
            li.textContent = "Nenhum projeto recente.";
            list.appendChild(li);
            return;
        }

        top.forEach((file) => {
            const li = document.createElement("li");
            li.textContent = file.name;
            li.style.cursor = "pointer";
            li.addEventListener("click", () => {
                showScreen("projects");
                openProjectFilePreview(file.id);
            });
            list.appendChild(li);
        });
    }

    function renderDashboardScheduleMini() {
        if (!currentUserData) return;

        let miniList = $("#dashboard-schedule-mini");
        const dashboardSide = $(".dashboard-side");
        if (!dashboardSide) return;

        if (!miniList) {
            const title = document.createElement("p");
            title.className = "muted";
            title.textContent = "Próximos prazos:";
            dashboardSide.appendChild(title);

            miniList = document.createElement("ul");
            miniList.id = "dashboard-schedule-mini";
            miniList.className = "simple-list";
            dashboardSide.appendChild(miniList);
        }

        miniList.innerHTML = "";

        const items = [...(currentUserData.schedule || [])].sort((a, b) => {
            if (!a.date || !b.date) return 0;
            return a.date.localeCompare(b.date);
        });

        const upcoming = items.slice(0, 3);

        upcoming.forEach((item) => {
            const li = document.createElement("li");
            const date = formatDateDisplay(item.date);
            li.textContent = `${date} · ${item.description || ""}`;
            miniList.appendChild(li);
        });

        if (!upcoming.length) {
            const li = document.createElement("li");
            li.textContent = "Nenhum evento cadastrado.";
            miniList.appendChild(li);
        }
    }

    function renderProfileForm() {
        if (!currentUserData) return;
        const profile = currentUserData.profile || {};

        const setVal = (id, value) => {
            const el = document.getElementById(id);
            if (el) el.value = value ?? "";
        };

        setVal("profile-name", profile.name);
        setVal("profile-lastname", profile.lastname);
        setVal("profile-email", profile.email);
        setVal("profile-phone", profile.phone);
        setVal("profile-address", profile.address);
        setVal("profile-course", profile.course);
        setVal("profile-level", profile.level);
    }

    function renderSubjectsManage() {
        if (!currentUserData) return;
        const list = $("#subject-manage-list");
        if (!list) return;

        list.innerHTML = "";
        const subjects = currentUserData.subjects || [];

        if (!subjects.length) {
            const li = document.createElement("li");
            li.textContent = "Nenhuma matéria cadastrada ainda.";
            list.appendChild(li);
            return;
        }

        subjects.forEach((subj) => {
            const li = document.createElement("li");
            li.className = "subject-item";

            const span = document.createElement("span");
            span.textContent = subj.name;

            const btn = document.createElement("button");
            btn.className = "subject-remove";
            btn.type = "button";
            btn.textContent = "Excluir";
            btn.addEventListener("click", () => {
                currentUserData.subjects = subjects.filter((s) => s.id !== subj.id);
                saveUserData();
                renderSubjectsManage();
                renderDashboardSubjects();
            });

            li.appendChild(span);
            li.appendChild(btn);
            list.appendChild(li);
        });
    }

    function renderProjects() {
        if (!currentUserData) return;

        const folderContainer = $("#folder-icons");
        const fileList = $("#project-file-list");
        if (!folderContainer || !fileList) return;

        const { folders = [], files = [] } = currentUserData.projects;

        // pastas
        folderContainer.innerHTML = "";
        folders.forEach((folder) => {
            const wrapper = document.createElement("div");
            wrapper.className = "folder-icon-big";
            wrapper.dataset.folderId = folder.id;

            const title = document.createElement("span");
            title.className = "folder-icon-title";
            title.textContent = folder.name || "Pasta";

            const close = document.createElement("button");
            close.className = "folder-close";
            close.type = "button";
            close.innerHTML = "×";
            close.addEventListener("click", (e) => {
                e.stopPropagation();
                if (
                    confirm(
                        "Remover esta pasta? Os arquivos continuarão disponíveis em 'Projetos recentes'."
                    )
                ) {
                    currentUserData.projects.folders = folders.filter(
                        (f) => f.id !== folder.id
                    );
                    // “desanexa” arquivos da pasta
                    currentUserData.projects.files.forEach((file) => {
                        if (file.folderId === folder.id) file.folderId = null;
                    });
                    saveUserData();
                    renderProjects();
                    renderDashboardRecentProjects();
                }
            });

            wrapper.addEventListener("click", () => {
                openFolderModal(folder.id);
            });

            wrapper.appendChild(title);
            wrapper.appendChild(close);
            folderContainer.appendChild(wrapper);
        });

        // arquivos recentes
        fileList.innerHTML = "";
        const sorted = [...files].sort(
            (a, b) => (b.addedAt || 0) - (a.addedAt || 0)
        );

        sorted.forEach((file) => {
            const li = document.createElement("li");
            li.className = "project-file";
            li.dataset.fileId = file.id;

            const left = document.createElement("span");
            left.className = "name";
            left.textContent = file.name;

            const right = document.createElement("span");
            right.className = "meta";

            const folder =
                folders.find((f) => f.id === file.folderId)?.name || "Sem pasta";
            const ext = getFileExtension(file.name) || "arquivo";
            right.textContent = `${folder} · ${ext} · ${formatBytes(file.size)}`;

            li.appendChild(left);
            li.appendChild(right);

            li.addEventListener("click", () => {
                openProjectFilePreview(file.id);
            });

            fileList.appendChild(li);
        });
    }

    function renderNotes() {
        if (!currentUserData) return;
        const list = $("#note-list");
        if (!list) return;

        list.innerHTML = "";
        const notes = currentUserData.notes || [];

        notes.forEach((note) => {
            const li = document.createElement("li");
            li.className = "note-item";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = !!note.done;
            checkbox.addEventListener("change", () => {
                note.done = checkbox.checked;
                saveUserData();
            });

            const input = document.createElement("input");
            input.type = "text";
            input.value = note.text;
            input.addEventListener("input", () => {
                note.text = input.value;
                saveUserData();
            });

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "note-remove";
            btn.textContent = "X";
            btn.addEventListener("click", () => {
                currentUserData.notes = notes.filter((n) => n.id !== note.id);
                saveUserData();
                renderNotes();
            });

            li.appendChild(checkbox);
            li.appendChild(input);
            li.appendChild(btn);
            list.appendChild(li);
        });
    }

    function renderSchedule() {
        if (!currentUserData) return;
        const list = $("#schedule-list");
        if (!list) return;

        list.innerHTML = "";

        const schedule = [...(currentUserData.schedule || [])].sort((a, b) => {
            if (!a.date || !b.date) return 0;
            return a.date.localeCompare(b.date);
        });

        schedule.forEach((item) => {
            const li = document.createElement("li");
            li.className = "schedule-item";

            const main = document.createElement("div");
            main.className = "schedule-item-main";

            const top = document.createElement("span");
            const date = formatDateDisplay(item.date);
            const subjectPart = item.subject ? ` · ${item.subject}` : "";
            top.textContent = `${date} - ${item.description || ""}${subjectPart}`;
            main.appendChild(top);

            const typeSpan = document.createElement("span");
            typeSpan.className = "schedule-item-type";
            typeSpan.textContent = item.type || "";
            main.appendChild(typeSpan);

            const btn = document.createElement("button");
            btn.className = "schedule-remove";
            btn.type = "button";
            btn.textContent = "Excluir";
            btn.addEventListener("click", () => {
                currentUserData.schedule = schedule.filter((s) => s.id !== item.id);
                saveUserData();
                renderSchedule();
                renderDashboardScheduleMini();
            });

            li.appendChild(main);
            li.appendChild(btn);
            list.appendChild(li);
        });

        if (!schedule.length) {
            const li = document.createElement("li");
            li.textContent = "Nenhum evento cadastrado ainda.";
            list.appendChild(li);
        }
    }

    function renderMediaList() {
        if (!currentUserData) return;
        const list = $("#modal-media-file-list");
        if (!list) return;

        const items = currentUserData.media[openMediaType] || [];
        list.innerHTML = "";

        if (!items.length) {
            const li = document.createElement("li");
            li.textContent =
                "Nenhum arquivo ainda. Clique em 'Adicionar' para incluir.";
            list.appendChild(li);
            return;
        }

        items.forEach((file) => {
            const li = document.createElement("li");
            li.className = "modal-file-item";

            const main = document.createElement("div");
            main.className = "modal-file-main";

            const nameSpan = document.createElement("span");
            nameSpan.className = "modal-file-name";
            nameSpan.textContent = file.name;
            nameSpan.style.cursor = "pointer";
            nameSpan.addEventListener("click", () => {
                openPreviewModal(file);
            });

            const meta = document.createElement("span");
            meta.className = "modal-file-meta";
            meta.textContent = `${file.type || "arquivo"} · ${formatBytes(
                file.size
            )}`;

            main.appendChild(nameSpan);
            main.appendChild(meta);

            const actions = document.createElement("div");
            actions.className = "modal-file-actions";

            const removeBtn = document.createElement("button");
            removeBtn.type = "button";
            removeBtn.className = "modal-remove";
            removeBtn.textContent = "X";
            removeBtn.addEventListener("click", () => {
                currentUserData.media[openMediaType] = items.filter(
                    (m) => m.id !== file.id
                );
                saveUserData();
                renderMediaList();
            });

            actions.appendChild(removeBtn);

            li.appendChild(main);
            li.appendChild(actions);
            list.appendChild(li);
        });
    }

    /* ================== MODAIS ================== */

    function openFolderModal(folderId) {
        if (!currentUserData) return;
        const modal = $("#modal-folder");
        if (!modal) return;

        const folder = (currentUserData.projects.folders || []).find(
            (f) => f.id === folderId
        );
        if (!folder) return;

        openFolderId = folderId;

        const titleEl = $("#modal-folder-title");
        if (titleEl) titleEl.textContent = folder.name || "Pasta";

        const list = $("#modal-folder-file-list");
        if (!list) return;

        const files = (currentUserData.projects.files || []).filter(
            (f) => f.folderId === folderId
        );

        list.innerHTML = "";

        if (!files.length) {
            const li = document.createElement("li");
            li.textContent =
                "Nenhum arquivo nesta pasta. Clique em 'Adicionar' para incluir.";
            list.appendChild(li);
        } else {
            files.forEach((file) => {
                const li = document.createElement("li");
                li.className = "modal-file-item";

                const main = document.createElement("div");
                main.className = "modal-file-main";

                const nameSpan = document.createElement("span");
                nameSpan.className = "modal-file-name";
                nameSpan.textContent = file.name;
                nameSpan.style.cursor = "pointer";
                nameSpan.addEventListener("click", () => {
                    openProjectFilePreview(file.id);
                });

                const meta = document.createElement("span");
                meta.className = "modal-file-meta";
                meta.textContent = `${getFileExtension(file.name) || "arquivo"} · ${formatBytes(
                    file.size
                )}`;

                main.appendChild(nameSpan);
                main.appendChild(meta);

                const actions = document.createElement("div");
                actions.className = "modal-file-actions";

                const removeBtn = document.createElement("button");
                removeBtn.type = "button";
                removeBtn.className = "modal-remove";
                removeBtn.textContent = "X";
                removeBtn.addEventListener("click", () => {
                    removeProjectFile(file.id);
                    openFolderModal(folderId); // re-render
                });

                actions.appendChild(removeBtn);

                li.appendChild(main);
                li.appendChild(actions);
                list.appendChild(li);
            });
        }

        modal.classList.add("open");
    }

    function openMediaModal(type) {
        if (!currentUserData) return;
        const modal = $("#modal-media");
        if (!modal) return;

        openMediaType = type === "videos" ? "videos" : "images";

        const titleEl = $("#modal-media-title");
        if (titleEl)
            titleEl.textContent =
                openMediaType === "images" ? "Imagens" : "Vídeos";

        renderMediaList();
        modal.classList.add("open");
    }

    function openPreviewModal(file) {
        const modal = $("#modal-preview");
        if (!modal) return;

        const titleEl = $("#preview-title");
        const metaEl = $("#preview-meta");
        const img = $("#preview-image");
        const fallback = $("#preview-fallback");

        if (titleEl) titleEl.textContent = file.name || "Arquivo";
        if (metaEl)
            metaEl.textContent = `${file.type || "arquivo"} · ${formatBytes(
                file.size
            )}`;

        if (file.dataUrl && file.type && file.type.startsWith("image/")) {
            if (img) {
                img.src = file.dataUrl;
                img.style.display = "block";
            }
            if (fallback) fallback.style.display = "none";
        } else {
            if (img) {
                img.src = "";
                img.style.display = "none";
            }
            if (fallback)
                fallback.style.display =
                    "block";
        }

        modal.classList.add("open");
    }

    function closeAllModals() {
        $$(".modal").forEach((m) => m.classList.remove("open"));
    }

    /* ================== ARQUIVOS / PROJETOS ================== */

    async function handleProjectFiles(fileList, folderId) {
        if (!currentUserData) return;
        const arr = Array.from(fileList || []);
        if (!arr.length) return;

        for (const file of arr) {
            let dataUrl = null;
            if (file.type && file.type.startsWith("image/")) {
                try {
                    dataUrl = await readFileAsDataURL(file);
                } catch (e) {
                    console.warn("Erro lendo imagem para preview", e);
                }
            }

            currentUserData.projects.files.push({
                id: uid(),
                name: file.name,
                size: file.size,
                type: file.type || "arquivo",
                folderId: folderId || null,
                dataUrl,
                addedAt: Date.now(),
            });
        }

        saveUserData();
        renderProjects();
        renderDashboardRecentProjects();
    }

    async function handleMediaFiles(fileList) {
        if (!currentUserData) return;
        const arr = Array.from(fileList || []);
        if (!arr.length) return;

        const target = currentUserData.media[openMediaType];
        const isImage = openMediaType === "images";

        for (const file of arr) {
            let dataUrl = null;
            if (isImage && file.type && file.type.startsWith("image/")) {
                try {
                    dataUrl = await readFileAsDataURL(file);
                } catch (e) {
                    console.warn("Erro lendo imagem", e);
                }
            }

            target.push({
                id: uid(),
                name: file.name,
                size: file.size,
                type: file.type || "arquivo",
                dataUrl,
            });
        }

        saveUserData();
        renderMediaList();
    }

    function removeProjectFile(fileId) {
        if (!currentUserData) return;
        currentUserData.projects.files = (
            currentUserData.projects.files || []
        ).filter((f) => f.id !== fileId);
        saveUserData();
        renderProjects();
        renderDashboardRecentProjects();
    }

    function openProjectFilePreview(fileId) {
        if (!currentUserData) return;
        const file = (currentUserData.projects.files || []).find(
            (f) => f.id === fileId
        );
        if (!file) return;
        openPreviewModal(file);
    }

    /* ================== AUTENTICAÇÃO ================== */

    function setupLandingAndAuth() {
        const btnLandingLogin = $("#btn-landing-login");
        const btnLandingRegister = $("#btn-landing-register");
        const backToLanding = $("#back-to-landing");
        const goToRegister = $("#go-to-register");

        const authTabs = $$(".auth-tab");
        const authPanels = $$(".auth-panel");

        function activateAuthTab(tab) {
            authTabs.forEach((btn) => {
                const active = btn.dataset.authTab === tab;
                btn.classList.toggle("active", active);
            });
            authPanels.forEach((panel) => {
                const active = panel.id === `${tab}-form`;
                panel.classList.toggle("active", active);
            });
        }

        if (btnLandingLogin)
            btnLandingLogin.addEventListener("click", () => {
                showView("auth");
                activateAuthTab("login");
            });

        if (btnLandingRegister)
            btnLandingRegister.addEventListener("click", () => {
                showView("auth");
                activateAuthTab("register");
            });

        if (backToLanding)
            backToLanding.addEventListener("click", () => {
                showView("landing");
            });

        if (goToRegister)
            goToRegister.addEventListener("click", () => {
                activateAuthTab("register");
            });

        authTabs.forEach((btn) => {
            btn.addEventListener("click", () => {
                const tab = btn.dataset.authTab;
                if (!tab) return;
                activateAuthTab(tab);
            });
        });

        // LOGIN
        const loginForm = $("#login-form");
        const loginUser = $("#login-user");
        const loginPassword = $("#login-password");
        const loginMessage = $("#login-message");

        if (loginForm) {
            loginForm.addEventListener("submit", (e) => {
                e.preventDefault();
                if (!loginUser || !loginPassword) return;

                const identifier = loginUser.value.trim();
                const password = loginPassword.value;

                if (!identifier || !password) return;

                const account = accounts.find(
                    (acc) =>
                        acc.username.toLowerCase() === identifier.toLowerCase() ||
                        acc.email.toLowerCase() === identifier.toLowerCase()
                );

                if (!account || account.password !== password) {
                    if (loginMessage) {
                        loginMessage.textContent =
                            "Usuário ou senha inválidos. Tente novamente.";
                        loginMessage.classList.add("error");
                    }
                    return;
                }

                // sucesso
                currentAccount = account;
                currentUserData = loadUserData(account);
                applyUserTheme();
                renderAfterLogin();
            });
        }

        // CADASTRO
        const registerForm = $("#register-form");
        const regName = $("#reg-name");
        const regLastname = $("#reg-lastname");
        const regUsername = $("#reg-username");
        const regEmail = $("#reg-email");
        const regPassword = $("#reg-password");
        const regCourse = $("#reg-course");
        const regLevel = $("#reg-level");
        const registerMessage = $("#register-message");

        if (registerForm) {
            registerForm.addEventListener("submit", (e) => {
                e.preventDefault();

                const username = regUsername.value.trim();
                const email = regEmail.value.trim().toLowerCase();
                const password = regPassword.value;

                if (!username || !email || !password) {
                    registerMessage.textContent = "Preencha todos os campos obrigatórios.";
                    registerMessage.classList.add("error");
                    return;
                }

                if (password.length < 4) {
                    registerMessage.textContent =
                        "Use uma senha com pelo menos 4 caracteres.";
                    registerMessage.classList.add("error");
                    return;
                }

                const exists = accounts.some(
                    (acc) =>
                        acc.username.toLowerCase() === username.toLowerCase() ||
                        acc.email.toLowerCase() === email
                );

                if (exists) {
                    registerMessage.textContent =
                        "Já existe uma conta com este usuário ou e-mail.";
                    registerMessage.classList.add("error");
                    return;
                }

                const storageKey = getUserStorageKey(username);
                const account = {
                    username,
                    email,
                    password,
                    storageKey,
                };
                accounts.push(account);
                saveAccounts();

                const course = regCourse.value.trim() || "Engenharia da Computação";
                const level = parseInt(regLevel.value, 10) || 8;

                currentAccount = account;
                currentUserData = createDefaultUserData({
                    name: regName.value.trim(),
                    lastname: regLastname.value.trim(),
                    email,
                    course,
                    level,
                });
                saveUserData();

                if (registerMessage) {
                    registerMessage.textContent = "Conta criada com sucesso!";
                    registerMessage.classList.remove("error");
                    registerMessage.classList.add("success");
                }

                applyUserTheme();
                renderAfterLogin();
            });
        }
    }

    function renderAfterLogin() {
        showView("app");
        showScreen("dashboard");
        renderDashboard();
        renderProfileForm();
        renderSubjectsManage();
        renderProjects();
        renderNotes();
        renderSchedule();
    }

    /* ================== NAVEGAÇÃO APP ================== */

    function setupNavigation() {
        // nav superior + menu mobile
        $$(".nav-link[data-screen]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const screen = btn.dataset.screen;
                if (!screen) return;
                showScreen(screen);
                closeMobileMenu();
            });
        });

        // back links
        $$(".back-link[data-screen]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const screen = btn.dataset.screen;
                if (!screen) return;
                showScreen(screen);
            });
        });

        const hamburger = $("#hamburger");
        const mobileMenu = $("#mobile-menu");
        if (hamburger && mobileMenu) {
            hamburger.addEventListener("click", () => {
                mobileMenu.classList.toggle("open");
            });
        }

        // logout
        const logoutDesktop = $("#logout-btn-desktop");
        const logoutMobile = $("#logout-btn-mobile");
        function logout() {
            currentAccount = null;
            currentUserData = null;
            closeMobileMenu();
            showView("landing");
            showScreen("dashboard");
        }
        if (logoutDesktop)
            logoutDesktop.addEventListener("click", () => logout());
        if (logoutMobile)
            logoutMobile.addEventListener("click", () => logout());
    }

    /* ================== PROJETOS / NOTAS / CRONOGRAMA / MATÉRIAS ================== */

    function setupProjects() {
        const btnAddFolder = $("#btn-add-folder");
        const btnAddFile = $("#btn-add-file");
        const btnSaveProjects = $("#btn-save-projects");
        const fileInput = $("#file-input");
        const fab = $("#projects-fab");

        if (btnAddFolder) {
            btnAddFolder.addEventListener("click", () => {
                if (!currentUserData) return;
                const name = prompt("Nome da pasta:", "Novo projeto") || "Nova pasta";
                currentUserData.projects.folders.push({
                    id: uid(),
                    name: name.trim() || "Nova pasta",
                });
                saveUserData();
                renderProjects();
            });
        }

        function triggerFileInput(folderId) {
            activeProjectFolderId = folderId || null;
            if (fileInput) fileInput.value = "";
            if (fileInput) fileInput.click();
        }

        if (btnAddFile) {
            btnAddFile.addEventListener("click", () => {
                triggerFileInput(null);
            });
        }

        if (fab) {
            fab.addEventListener("click", () => {
                triggerFileInput(null);
            });
        }

        if (fileInput) {
            fileInput.addEventListener("change", async (e) => {
                const files = e.target.files;
                if (!files || !files.length) return;
                await handleProjectFiles(files, activeProjectFolderId);
                activeProjectFolderId = null;
            });
        }

        // modal pasta: botão adicionar
        const btnModalAdd = $("#btn-modal-add-file");
        if (btnModalAdd) {
            btnModalAdd.addEventListener("click", () => {
                if (!openFolderId) return;
                triggerFileInput(openFolderId);
            });
        }

        // salvar projetos (aqui só dá um feedback, eles já são salvos automaticamente)
        if (btnSaveProjects) {
            btnSaveProjects.addEventListener("click", () => {
                if (!currentUserData) return;
                saveUserData();
                alert("Projetos salvos localmente neste navegador.");
            });
        }
    }

    function setupNotesAndMedia() {
        const noteForm = $("#note-form");
        const noteText = $("#note-text");

        if (noteForm) {
            noteForm.addEventListener("submit", (e) => {
                e.preventDefault();
                if (!currentUserData) return;

                const text = (noteText && noteText.value.trim()) || "";
                if (!text) return;

                currentUserData.notes.push({
                    id: uid(),
                    text,
                    done: false,
                });
                if (noteText) noteText.value = "";
                saveUserData();
                renderNotes();
            });
        }

        // pastas de imagens / vídeos
        const folderBlocks = $$("#screen-notes .folder-block");
        if (folderBlocks[0]) {
            folderBlocks[0].addEventListener("click", () => {
                openMediaModal("images");
            });
        }
        if (folderBlocks[1]) {
            folderBlocks[1].addEventListener("click", () => {
                openMediaModal("videos");
            });
        }

        const mediaInput = $("#modal-media-input");
        const btnAddMedia = $("#btn-modal-add-media");
        if (btnAddMedia && mediaInput) {
            btnAddMedia.addEventListener("click", () => {
                if (openMediaType === "images") {
                    mediaInput.accept = "image/*";
                } else {
                    mediaInput.accept = "video/*";
                }
                mediaInput.value = "";
                mediaInput.click();
            });

            mediaInput.addEventListener("change", async (e) => {
                const files = e.target.files;
                if (!files || !files.length) return;
                await handleMediaFiles(files);
            });
        }
    }

    function setupSchedule() {
        const scheduleForm = $("#schedule-form");
        if (!scheduleForm) return;

        const inputDate = $("#schedule-date");
        const inputType = $("#schedule-type");
        const inputDesc = $("#schedule-description");
        const inputSubject = $("#schedule-subject");

        scheduleForm.addEventListener("submit", (e) => {
            e.preventDefault();
            if (!currentUserData) return;

            const date = inputDate && inputDate.value;
            const type = inputType && inputType.value;
            const description = inputDesc && inputDesc.value.trim();
            const subject = inputSubject && inputSubject.value.trim();

            if (!date || !description) return;

            currentUserData.schedule.push({
                id: uid(),
                date,
                type: type || "Outro",
                description,
                subject,
            });

            if (inputDesc) inputDesc.value = "";
            if (inputSubject) inputSubject.value = "";
            saveUserData();
            renderSchedule();
            renderDashboardScheduleMini();
        });
    }

    function setupSubjects() {
        const form = $("#subject-form");
        if (!form) return;

        const inputName = $("#subject-name");

        form.addEventListener("submit", (e) => {
            e.preventDefault();
            if (!currentUserData) return;

            const name = inputName && inputName.value.trim();
            if (!name) return;

            currentUserData.subjects.push({
                id: uid(),
                name,
            });
            if (inputName) inputName.value = "";
            saveUserData();
            renderSubjectsManage();
            renderDashboardSubjects();
        });
    }

    function setupProfile() {
        const profileForm = $("#profile-form");
        const msg = $("#profile-message");

        if (!profileForm) return;

        profileForm.addEventListener("submit", (e) => {
            e.preventDefault();
            if (!currentUserData) return;

            const profile = currentUserData.profile || {};

            const getVal = (id) => {
                const el = document.getElementById(id);
                return el ? el.value.trim() : "";
            };

            profile.name = getVal("profile-name");
            profile.lastname = getVal("profile-lastname");
            profile.email = getVal("profile-email");
            profile.phone = getVal("profile-phone");
            profile.address = getVal("profile-address");
            profile.course = getVal("profile-course");
            profile.level = parseInt(getVal("profile-level"), 10) || profile.level;

            currentUserData.profile = profile;
            saveUserData();
            renderDashboard();

            if (msg) {
                msg.textContent = "Dados salvos com sucesso.";
                msg.classList.remove("error");
                msg.classList.add("success");
                setTimeout(() => {
                    msg.textContent = "";
                }, 2500);
            }
        });
    }

    function setupSettings() {
        const themeToggle = $("#theme-toggle");
        if (themeToggle) {
            themeToggle.addEventListener("click", () => toggleTheme());
        }

        const clearBtn = $("#clear-user-data");
        if (clearBtn) {
            clearBtn.addEventListener("click", () => {
                if (!currentAccount) return;
                if (
                    confirm(
                        "Apagar todos os dados deste usuário neste navegador? Esta ação não pode ser desfeita."
                    )
                ) {
                    localStorage.removeItem(currentAccount.storageKey);
                    currentUserData = createDefaultUserData({
                        email: currentAccount.email,
                    });
                    saveUserData();
                    renderAfterLogin();
                }
            });
        }
    }

    function setupModalsGeneric() {
        // botões de fechar
        $$("[data-close-modal]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const modal = btn.closest(".modal");
                if (modal) modal.classList.remove("open");
            });
        });

        // clique fora fecha
        $$(".modal").forEach((modal) => {
            modal.addEventListener("click", (e) => {
                if (e.target === modal) modal.classList.remove("open");
            });
        });
    }

    /* ================== INIT ================== */

    function init() {
        document.body.dataset.theme = document.body.dataset.theme || "light";
        accounts = loadAccounts();

        setupLandingAndAuth();
        setupNavigation();
        setupProjects();
        setupNotesAndMedia();
        setupSchedule();
        setupSubjects();
        setupProfile();
        setupSettings();
        setupModalsGeneric();

        // inicia na landing
        showView("landing");
        showScreen("dashboard");
    }

    document.addEventListener("DOMContentLoaded", init);
})();
