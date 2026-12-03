# Blueprint lokalnego Miniona

Diagram procesu opisanego w [SKILL.md](SKILL.md).
**D** — krok deterministyczny, **A** — analiza LLM, **H** — decyzja człowieka.

```mermaid
flowchart TD
    START(["Zgłoszenie → Napraw z AI"])
    VALIDATE["D · Walidacja danych i gotowości"]
    VALID{"D · Dane poprawne?"}
    REJECT(["Odrzucenie żądania"])
    QUEUE["D · Lokalna kolejka Node.js<br/>Zgłoszenie: W realizacji"]
    BRANCH["D · Osobny klon GitHub<br/>Gałąź minion/agentN-UUID"]
    SEARCH["D · Wyszukanie tekstu<br/>Kontekst stron, formularzy i tłumaczeń"]
    FOUND{"D · Znaleziono kandydatów?"}
    MODEL["A · OpenAI lub Gemini<br/>Wybór wystąpień na podstawie zgłoszenia"]
    CLEAR{"A · Wybór jednoznaczny?"}
    EDIT["D · Kontrolowana zamiana tekstu"]
    CHECK["D · Kontrola diff<br/>Składnia i build w Dockerze<br/>Regresja wizualna, gdy wymagana"]
    PASS{"D · Kontrole przeszły?"}
    RETRY{"D · Pozostała druga próba?"}
    RESTORE["D · Cofnięcie poprzedniej poprawki<br/>Przekazanie błędów kontroli do LLM"]
    PUBLISH{"D · Publikacja PR włączona?"}
    VERIFIED(["Zweryfikowano lokalnie<br/>Bez commita i PR<br/>Zgłoszenie: Otwarte"])
    PR["D · Commit → push → Pull Request<br/>Zapis linku w zgłoszeniu"]
    REVIEW["H · Code Review<br/>Zgłoszenie: Code Review"]
    DECISION{"H · Akceptacja zmian?"}
    MERGE(["H · Ręczny merge<br/>i zamknięcie zgłoszenia"])
    HUMAN(["Wymaga człowieka<br/>Raport z przyczyną<br/>Zgłoszenie: Otwarte"])

    START --> VALIDATE --> VALID
    VALID -- Nie --> REJECT
    VALID -- Tak --> QUEUE --> BRANCH --> SEARCH --> FOUND
    FOUND -- Nie lub zbyt wiele --> HUMAN
    FOUND -- Tak --> MODEL --> CLEAR
    CLEAR -- Nie --> HUMAN
    CLEAR -- Tak --> EDIT --> CHECK --> PASS
    PASS -- Nie --> RETRY
    RETRY -- Tak --> RESTORE --> MODEL
    RETRY -- Nie --> HUMAN
    PASS -- Tak --> PUBLISH
    PUBLISH -- Nie --> VERIFIED
    PUBLISH -- Tak --> PR --> REVIEW --> DECISION
    DECISION -- Tak --> MERGE
    DECISION -- Nie --> MANUAL["H · Ręczna realizacja<br/>i aktualizacja statusu zgłoszenia"]

    classDef deterministic fill:#e8f4ef,stroke:#278064,color:#183d31;
    classDef agent fill:#eeeafa,stroke:#8060b0,color:#392557;
    classDef human fill:#fff3dc,stroke:#ba872f,color:#60420d;
    classDef failure fill:#fbeceb,stroke:#b65b53,color:#682c27;

    class VALIDATE,VALID,QUEUE,BRANCH,SEARCH,FOUND,EDIT,CHECK,PASS,RETRY,RESTORE,PUBLISH,PR,VERIFIED deterministic;
    class MODEL,CLEAR agent;
    class REVIEW,DECISION,MERGE,MANUAL human;
    class HUMAN,REJECT failure;
```

Model wybiera miejsca poprawki; lokalny kod wykonuje zamianę i kontrole.
Agent nie scala ani nie wdraża zmian. Decyzje po Code Review i aktualizacja
statusu zgłoszenia są ręczne. Błąd modelu, środowiska lub publikacji może
zakończyć przebieg wcześniej jako wymagający człowieka.
