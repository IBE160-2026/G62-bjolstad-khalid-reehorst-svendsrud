import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const getMock = vi.hoisted(() => vi.fn());
const postMock = vi.hoisted(() => vi.fn());
const patchMock = vi.hoisted(() => vi.fn());
const deleteMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({
  api: { GET: getMock, POST: postMock, PATCH: patchMock, DELETE: deleteMock },
}));
// The week strip has its own tests; its status region would clash with the toast's here.
vi.mock("@/components/week-strip", () => ({ WeekStrip: () => null }));
const searchMock = vi.hoisted(() => ({ value: "" }));
const pushMock = vi.hoisted(() => vi.fn());
// Quagga2 (story 3.8): init answers with `quagga.initError`; tests feed reads to `detected`.
const quagga = vi.hoisted(() => {
  const state = {
    initError: null as unknown,
    detected: null as null | ((result: unknown) => void),
    init: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(() => Promise.resolve()),
    onDetected: vi.fn(),
    offDetected: vi.fn(),
  };
  state.init.mockImplementation((_config: unknown, done: (e: unknown) => void) => {
    done(state.initError);
    return Promise.resolve();
  });
  state.onDetected.mockImplementation((handler: (result: unknown) => void) => {
    state.detected = handler;
  });
  return state;
});
vi.mock("@ericblade/quagga2", () => ({ default: quagga }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/mat",
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(searchMock.value),
}));

import {
  expectInPoliteLiveRegion,
  expectOpenerSheetFocusCycle,
  expectOpenerSheetFocusCycleWithoutFocus,
} from "@/test/sheet-a11y";

import { FoodDay } from "./food-day";

// jsdom has no modal dialog; mimic the parts the browser gives us (open state, close event).
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(
    this: HTMLDialogElement,
  ) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

const TODAY = "2026-11-16";
const HAVREMEL = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Havremel",
  source: "matvaretabellen",
  kcal_per_100g: 369,
  protein_g: 14.1,
  carbs_g: 57.2,
  fat_g: 6.7,
};
const MILK = {
  ...HAVREMEL,
  id: "00000000-0000-4000-8000-000000000002",
  name: "Helmelk",
  kcal_per_100g: 63,
};

type Entry = {
  name: string;
  meal: string;
  grams: number;
  kcal: number;
  id?: string;
  kcal_per_100g_snapshot?: number;
  serving_size_g?: number | null;
};

function day(entries: Entry[] = []) {
  const meals = ["breakfast", "lunch", "dinner", "snack"].map((meal) => {
    const inMeal = entries
      .filter((entry) => entry.meal === meal)
      .map((entry, index) => ({
        id: `${meal}-${index}`,
        food_item_id: HAVREMEL.id,
        date: TODAY,
        kcal_per_100g_snapshot: 0,
        source: "matvaretabellen",
        serving_size_g: null,
        created_at: "2026-11-16T11:00:00Z",
        ...entry,
      }));
    return {
      meal,
      entries: inMeal,
      total_kcal: inMeal.reduce((sum, e) => sum + e.kcal, 0),
    };
  });
  return {
    date: TODAY,
    meals,
    total_kcal: entries.reduce((sum, e) => sum + e.kcal, 0),
  };
}

let currentDay = day();
let searchResults: unknown[] = [];
// What GET /api/food/recent answers (story 3.4); a new user has none.
let recentFoods: unknown[] = [];
// Overrides the recent answer, e.g. a deferred promise or an error.
let recentAnswer: (() => Promise<unknown>) | null = null;
// What GET /api/food/barcode/{code} answers (story 3.3).
let barcodeAnswer: { data?: unknown; error?: unknown } = {};

function mockApi() {
  getMock.mockImplementation((path: string) =>
    Promise.resolve(
      path === "/api/food/entries"
        ? { data: currentDay, error: undefined }
        : path === "/api/food/barcode/{code}"
          ? barcodeAnswer
          : path === "/api/food/recent"
            ? (recentAnswer?.() ?? { data: recentFoods, error: undefined })
            : { data: searchResults, error: undefined },
    ),
  );
}

function renderDay() {
  mockApi();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <FoodDay />
    </QueryClientProvider>,
  );
}

async function openLunch() {
  renderDay();
  fireEvent.click(
    await screen.findByRole("button", { name: "Legg til i Lunsj" }),
  );
  return screen.getByRole("dialog", { name: "Legg til mat" });
}

async function openDinner() {
  renderDay();
  fireEvent.click(
    await screen.findByRole("button", { name: "Legg til i Middag" }),
  );
  return screen.getByRole("dialog", { name: "Legg til mat" });
}

async function searchAndPick(dialog: HTMLElement, query: string, name: string) {
  fireEvent.change(within(dialog).getByLabelText("Søk etter matvare"), {
    target: { value: query },
  });
  fireEvent.click(
    await within(dialog).findByRole("option", { name: new RegExp(name) }),
  );
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-16T11:00:00Z")); // 12:00 in Oslo
  searchMock.value = "";
  currentDay = day();
  searchResults = [HAVREMEL];
  recentFoods = [];
  recentAnswer = null;
  barcodeAnswer = {};
});

afterEach(() => {
  vi.useRealTimers();
  getMock.mockReset();
  postMock.mockReset();
  patchMock.mockReset();
  deleteMock.mockReset();
});

describe("FoodDay", () => {
  it("shows today's four Meals, totals from the API and the attribution", async () => {
    currentDay = day([
      { name: "Helmelk", meal: "lunch", grams: 50, kcal: 31.5 },
      { name: "Helmelk", meal: "lunch", grams: 100, kcal: 63 },
      { name: "Havremel", meal: "breakfast", grams: 400, kcal: 1476 },
    ]);
    renderDay();

    expect(await screen.findByTestId("meal-lunch-total")).toHaveTextContent(
      "95 kcal",
    );
    expect(screen.getByTestId("meal-breakfast-total")).toHaveTextContent(
      "1 476 kcal",
    );
    expect(screen.getByTestId("day-total")).toHaveTextContent("1 571 kcal");
    for (const label of ["Frokost", "Lunsj", "Middag", "Mellommåltid"]) {
      expect(screen.getByRole("heading", { name: label })).toBeInTheDocument();
    }
    expect(
      screen.getAllByText(/Matvaretabellen 2026\. Mattilsynet\./),
    ).not.toHaveLength(0);
    expect(getMock).toHaveBeenCalledWith("/api/food/entries", {
      params: { query: { date: TODAY } },
    });
  });

  it("invites the first entry on an empty day", async () => {
    renderDay();
    expect(
      await screen.findByText(
        "Du har ikke logget noe i dag ennå. Legg til et måltid.",
      ),
    ).toBeInTheDocument();
  });

  it("opens the sheet with Søk active for a new user, every method enabled and the search focused", async () => {
    const dialog = await openLunch();

    expect(within(dialog).getByRole("tab", { name: "Søk" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(within(dialog).getByRole("tab", { name: "Manuelt" })).toBeEnabled();
    expect(
      within(dialog).getByRole("tab", { name: "Skriv strekkode" }),
    ).toBeEnabled();
    expect(
      within(dialog).getByRole("tab", { name: "Nylig brukt" }),
    ).toBeEnabled();
    expect(within(dialog).queryByText("Kommer snart")).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText("Søk etter matvare")).toHaveFocus();
    expect(
      within(dialog).getByText(/Matvaretabellen 2026/),
    ).toBeInTheDocument();
  });

  it("shows search states: too short, results, and no match", async () => {
    const dialog = await openLunch();
    const input = within(dialog).getByLabelText("Søk etter matvare");

    fireEvent.change(input, { target: { value: "m" } });
    expect(
      within(dialog).getByText("Skriv minst to bokstaver."),
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "mel" } });
    expect(
      await within(dialog).findByRole("option", { name: /Havremel/ }),
    ).toBeInTheDocument();
    expect(getMock).toHaveBeenCalledWith("/api/food/items", {
      params: { query: { q: "mel" } },
    });

    searchResults = [];
    fireEvent.change(input, { target: { value: "xyzq" } });
    expect(await within(dialog).findByText("Ingen treff")).toBeInTheDocument();
    expect(within(dialog).getByText("Prøv et annet ord.")).toBeInTheDocument();
    expect(getMock).not.toHaveBeenCalledWith("/api/food/items", {
      params: { query: { q: "m" } },
    });
  });

  it("Enter picks the highlighted result", async () => {
    const dialog = await openLunch();
    const input = within(dialog).getByLabelText("Søk etter matvare");
    fireEvent.change(input, { target: { value: "mel" } });
    await within(dialog).findByRole("option", { name: /Havremel/ });

    fireEvent.keyDown(input, { key: "Enter" });

    expect(
      within(dialog).getByRole("heading", { name: "Havremel" }),
    ).toBeInTheDocument();
  });

  it("shows a live kcal preview while typing grams", async () => {
    searchResults = [MILK];
    const dialog = await openLunch();
    await searchAndPick(dialog, "melk", "Helmelk");

    const grams = within(dialog).getByLabelText("Mengde (g)");
    expect(grams).toHaveFocus();
    fireEvent.change(grams, { target: { value: "150" } });
    expect(within(dialog).getByTestId("kcal-preview")).toHaveTextContent(
      "95 kcal",
    );
    fireEvent.change(grams, { target: { value: "" } });
    expect(within(dialog).getByTestId("kcal-preview")).toHaveTextContent(
      "– kcal",
    );
  });

  it("validates grams before sending", async () => {
    const dialog = await openLunch();
    await searchAndPick(dialog, "mel", "Havremel");
    const grams = within(dialog).getByLabelText("Mengde (g)");

    for (const [value, message] of [
      ["0", "Skriv inn en mengde over 0 g."],
      ["5000,1", "Skriv inn en mengde på høyst 5 000 g."],
      ["12,34", "Skriv mengden med høyst én desimal."],
    ]) {
      fireEvent.change(grams, { target: { value } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));
      expect(await within(dialog).findByText(message)).toBeInTheDocument();
      expect(grams).toHaveAttribute("aria-invalid", "true");
    }
    expect(postMock).not.toHaveBeenCalled();
  });

  it("preselects the Meal from the row; Logg mat uses the time of day", async () => {
    const dialog = await openLunch();
    await searchAndPick(dialog, "mel", "Havremel");
    expect(within(dialog).getByLabelText("Måltid")).toHaveValue("lunch");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lukk" }));

    vi.setSystemTime(new Date("2026-11-16T19:30:00Z")); // 20:30 in Oslo
    fireEvent.click(screen.getByRole("button", { name: "Logg mat" }));
    await searchAndPick(dialog, "mel", "Havremel");
    expect(within(dialog).getByLabelText("Måltid")).toHaveValue("snack");
  });

  it("saves, closes the sheet and updates Lunsj and the day total without reload", async () => {
    const dialog = await openLunch();
    await searchAndPick(dialog, "mel", "Havremel");
    fireEvent.change(within(dialog).getByLabelText("Mengde (g)"), {
      target: { value: "150" },
    });
    expect(within(dialog).getByTestId("kcal-preview")).toHaveTextContent(
      "554 kcal",
    );

    postMock.mockImplementation(() => {
      currentDay = day([
        { name: "Havremel", meal: "lunch", grams: 150, kcal: 553.5 },
      ]);
      return Promise.resolve({
        data: { ...currentDay.meals[1].entries[0] },
        error: undefined,
      });
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
    expect(postMock).toHaveBeenCalledWith("/api/food/entries", {
      body: {
        food_item_id: HAVREMEL.id,
        date: TODAY,
        meal: "lunch",
        grams: 150,
      },
    });
    await waitFor(() =>
      expect(screen.getByTestId("meal-lunch-total")).toHaveTextContent(
        "554 kcal",
      ),
    );
    expect(screen.getByTestId("day-total")).toHaveTextContent("554 kcal");
    expect(screen.getByText("Havremel")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Legg til i Lunsj" }),
    ).toHaveFocus();
  });

  it("shows and logs to the date in ?dato= (story 6.3)", async () => {
    searchMock.value = "dato=2026-11-14";
    const dialog = await openLunch();

    expect(getMock).toHaveBeenCalledWith("/api/food/entries", {
      params: { query: { date: "2026-11-14" } },
    });
    expect(
      screen.getByRole("heading", { level: 2, name: "lørdag 14. november" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Du har ikke logget noe denne dagen. Legg til et måltid."),
    ).toBeInTheDocument();
    await searchAndPick(dialog, "mel", "Havremel");
    postMock.mockResolvedValue({
      data: { ...day([{ name: "Havremel", meal: "lunch", grams: 100, kcal: 369 }]).meals[1].entries[0], date: "2026-11-14" },
      error: undefined,
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith("/api/food/entries", {
        body: {
          food_item_id: HAVREMEL.id,
          date: "2026-11-14",
          meal: "lunch",
          grams: 100,
        },
      }),
    );
  });

  it("shows the backend's grams field error", async () => {
    const dialog = await openLunch();
    await searchAndPick(dialog, "mel", "Havremel");
    postMock.mockResolvedValue({
      data: undefined,
      error: {
        error: {
          code: "validation_error",
          message: "Forespørselen er ugyldig.",
          fields: [
            {
              field: "grams",
              message: "Skriv inn en mengde på høyst 5 000 g.",
            },
          ],
        },
      },
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

    expect(
      await within(dialog).findByText("Skriv inn en mengde på høyst 5 000 g."),
    ).toBeInTheDocument();
    expect(dialog).toHaveAttribute("open");
  });

  it("moves the highlight with the arrow keys, clamps it, and resets it on a new query", async () => {
    searchResults = [HAVREMEL, MILK];
    const dialog = await openLunch();
    const input = within(dialog).getByRole("combobox", {
      name: "Søk etter matvare",
    });
    expect(input).toHaveAttribute("maxLength", "100");
    fireEvent.change(input, { target: { value: "mel" } });
    const [first, second] = await within(dialog).findAllByRole("option");
    expect(within(dialog).getByRole("listbox")).toHaveAttribute(
      "id",
      input.getAttribute("aria-controls"),
    );
    expect(input).toHaveAttribute("aria-expanded", "true");
    const selected = () => input.getAttribute("aria-activedescendant");

    expect(selected()).toBe(first.id);
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(selected()).toBe(first.id);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(selected()).toBe(second.id);
    expect(second).toHaveAttribute("aria-selected", "true");

    fireEvent.change(input, { target: { value: "melk" } });
    expect(input.getAttribute("aria-activedescendant")).toMatch(/option-0$/);
    // The shown results still belong to "mel": Enter waits for the new ones.
    fireEvent.keyDown(input, { key: "Enter" });
    expect(
      within(dialog).queryByLabelText("Mengde (g)"),
    ).not.toBeInTheDocument();

    await waitFor(() =>
      expect(getMock).toHaveBeenCalledWith("/api/food/items", {
        params: { query: { q: "melk" } },
      }),
    );
    await waitFor(() => {
      fireEvent.keyDown(input, { key: "ArrowDown" });
      fireEvent.keyDown(input, { key: "Enter" });
      expect(
        within(dialog).getByRole("heading", { name: "Helmelk" }),
      ).toBeInTheDocument();
    });
  });

  it("shows a non-grams field error from the backend instead of failing silently", async () => {
    const dialog = await openLunch();
    await searchAndPick(dialog, "mel", "Havremel");
    postMock.mockResolvedValue({
      data: undefined,
      error: {
        error: {
          code: "validation_error",
          message: "Forespørselen er ugyldig.",
          fields: [{ field: "date", message: "Sjekk verdien i dette feltet." }],
        },
      },
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Sjekk verdien i dette feltet.",
    );
    expect(dialog).toHaveAttribute("open");
  });

  it("shows grams with a thousands space", async () => {
    currentDay = day([
      { name: "Helmelk", meal: "lunch", grams: 1000, kcal: 630 },
    ]);
    renderDay();
    expect(await screen.findByText("1 000 g")).toBeInTheDocument();
  });

  it("moves to the new Oslo date at midnight", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-16T22:59:30Z")); // 23:59:30 in Oslo
    renderDay();
    await waitFor(() =>
      expect(getMock).toHaveBeenCalledWith("/api/food/entries", {
        params: { query: { date: "2026-11-16" } },
      }),
    );

    await act(() => vi.advanceTimersByTimeAsync(32_000));

    await waitFor(() =>
      expect(getMock).toHaveBeenCalledWith("/api/food/entries", {
        params: { query: { date: "2026-11-17" } },
      }),
    );
  });

  it("re-reads the Oslo date when the tab becomes visible again", async () => {
    renderDay();
    await screen.findByTestId("meal-lunch-total");
    vi.setSystemTime(new Date("2026-11-17T07:00:00Z"));

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await waitFor(() =>
      expect(getMock).toHaveBeenCalledWith("/api/food/entries", {
        params: { query: { date: "2026-11-17" } },
      }),
    );
  });

  describe("own food (story 3.2)", () => {
    const LEFSE = {
      id: "00000000-0000-4000-8000-000000000003",
      name: "Mormors lefse",
      source: "user",
      kcal_per_100g: 320,
      protein_g: null,
      carbs_g: null,
      fat_g: null,
      serving_size_g: null,
    };

    async function noMatch(dialog: HTMLElement, query = "xyzq") {
      searchResults = [];
      fireEvent.change(within(dialog).getByLabelText("Søk etter matvare"), {
        target: { value: query },
      });
      await within(dialog).findByText("Ingen treff");
    }

    it("opens the form from Ingen treff with the search text as name", async () => {
      const dialog = await openLunch();
      await noMatch(dialog);

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Registrer selv" }),
      );

      expect(within(dialog).getByLabelText("Navn")).toHaveValue("xyzq");
      expect(
        within(dialog).getByLabelText("Kalorier per 100 g (kcal)"),
      ).toHaveFocus();
      expect(
        within(dialog).getByRole("tab", { name: "Manuelt" }),
      ).toHaveAttribute("aria-selected", "true");
    });

    it("opens an empty form from the Manuelt tab with the name focused", async () => {
      const dialog = await openLunch();

      fireEvent.click(within(dialog).getByRole("tab", { name: "Manuelt" }));

      const name = within(dialog).getByLabelText("Navn");
      expect(name).toHaveValue("");
      expect(name).toHaveFocus();
    });

    it("validates before sending and focuses the first invalid field", async () => {
      const dialog = await openLunch();
      fireEvent.click(within(dialog).getByRole("tab", { name: "Manuelt" }));
      fireEvent.change(
        within(dialog).getByLabelText("Kalorier per 100 g (kcal)"),
        {
          target: { value: "901" },
        },
      );
      fireEvent.change(within(dialog).getByLabelText("Protein (g)"), {
        target: { value: "40" },
      });
      fireEvent.change(within(dialog).getByLabelText("Karbohydrater (g)"), {
        target: { value: "40" },
      });
      fireEvent.change(within(dialog).getByLabelText("Fett (g)"), {
        target: { value: "40" },
      });

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Lagre matvare" }),
      );

      expect(
        within(dialog).getByText("Skriv navnet på matvaren."),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByText("Kalorier per 100 g må være mellom 0 og 900."),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByText(
          "Protein, karbohydrater og fett kan til sammen ikke være mer enn 100 g.",
        ),
      ).toBeInTheDocument();
      expect(within(dialog).getByLabelText("Navn")).toHaveFocus();
      expect(within(dialog).getByLabelText("Navn")).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      expect(postMock).not.toHaveBeenCalled();
    });

    it("shows the backend's field errors on the right field", async () => {
      const dialog = await openLunch();
      fireEvent.click(within(dialog).getByRole("tab", { name: "Manuelt" }));
      fireEvent.change(within(dialog).getByLabelText("Navn"), {
        target: { value: "Lefse" },
      });
      fireEvent.change(
        within(dialog).getByLabelText("Kalorier per 100 g (kcal)"),
        {
          target: { value: "320" },
        },
      );
      postMock.mockResolvedValue({
        data: undefined,
        error: {
          error: {
            code: "validation_error",
            message: "Forespørselen er ugyldig.",
            fields: [
              {
                field: "kcal_per_100g",
                message: "Sjekk verdien i dette feltet.",
              },
            ],
          },
        },
      });

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Lagre matvare" }),
      );

      expect(
        await within(dialog).findByText("Sjekk verdien i dette feltet."),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByLabelText("Kalorier per 100 g (kcal)"),
      ).toHaveFocus();
    });

    it("creates the item, opens the amount picker with the same Meal and logs it", async () => {
      const dialog = await openDinner();
      await noMatch(dialog);
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Registrer selv" }),
      );
      fireEvent.change(within(dialog).getByLabelText("Navn"), {
        target: { value: "Mormors lefse" },
      });
      fireEvent.change(
        within(dialog).getByLabelText("Kalorier per 100 g (kcal)"),
        {
          target: { value: "320" },
        },
      );
      fireEvent.change(within(dialog).getByLabelText("Fett (g)"), {
        target: { value: "10,5" },
      });
      postMock.mockImplementation((path: string) => {
        if (path === "/api/food/items") {
          return Promise.resolve({
            data: { ...LEFSE, fat_g: 10.5 },
            error: undefined,
          });
        }
        currentDay = day([
          { name: "Mormors lefse", meal: "dinner", grams: 80, kcal: 256 },
        ]);
        return Promise.resolve({
          data: { ...currentDay.meals[2].entries[0] },
          error: undefined,
        });
      });

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Lagre matvare" }),
      );

      expect(
        await within(dialog).findByRole("heading", { name: "Mormors lefse" }),
      ).toBeInTheDocument();
      expect(postMock).toHaveBeenCalledWith("/api/food/items", {
        body: {
          name: "Mormors lefse",
          kcal_per_100g: 320,
          protein_g: null,
          carbs_g: null,
          fat_g: 10.5,
          serving_size_g: null,
          barcode: null,
        },
      });
      expect(within(dialog).getByLabelText("Måltid")).toHaveValue("dinner");

      fireEvent.change(within(dialog).getByLabelText("Mengde (g)"), {
        target: { value: "80" },
      });
      expect(within(dialog).getByTestId("kcal-preview")).toHaveTextContent(
        "256 kcal",
      );
      fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

      await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
      expect(postMock).toHaveBeenCalledWith("/api/food/entries", {
        body: {
          food_item_id: LEFSE.id,
          date: TODAY,
          meal: "dinner",
          grams: 80,
        },
      });
      await waitFor(() =>
        expect(screen.getByTestId("meal-dinner-total")).toHaveTextContent(
          "256 kcal",
        ),
      );
    });

    async function openManual() {
      const dialog = await openLunch();
      fireEvent.click(within(dialog).getByRole("tab", { name: "Manuelt" }));
      return dialog;
    }

    function type(dialog: HTMLElement, label: string, value: string) {
      fireEvent.change(within(dialog).getByLabelText(label), {
        target: { value },
      });
    }

    it("keeps a fat range error when protein or carbs change, but clears the sum error", async () => {
      const dialog = await openManual();
      const save = () =>
        fireEvent.click(
          within(dialog).getByRole("button", { name: "Lagre matvare" }),
        );
      type(dialog, "Navn", "Lefse");
      type(dialog, "Kalorier per 100 g (kcal)", "300");
      type(dialog, "Fett (g)", "101");
      save();
      expect(
        within(dialog).getByText("Fett må være mellom 0 og 100 g."),
      ).toBeInTheDocument();
      type(dialog, "Protein (g)", "5");
      expect(
        within(dialog).getByText("Fett må være mellom 0 og 100 g."),
      ).toBeInTheDocument();

      type(dialog, "Fett (g)", "50");
      type(dialog, "Karbohydrater (g)", "60");
      save();
      const sum =
        "Protein, karbohydrater og fett kan til sammen ikke være mer enn 100 g.";
      expect(within(dialog).getByText(sum)).toBeInTheDocument();
      type(dialog, "Karbohydrater (g)", "10");
      expect(within(dialog).queryByText(sum)).not.toBeInTheDocument();
      expect(postMock).not.toHaveBeenCalled();
    });

    it("sends only one create when the form is submitted twice in the same tick", async () => {
      const dialog = await openManual();
      type(dialog, "Navn", "Mormors lefse");
      type(dialog, "Kalorier per 100 g (kcal)", "320");
      postMock.mockReturnValue(new Promise(() => {}));
      const form = within(dialog).getByRole("form", {
        name: "Registrer matvare",
      });

      // One act: React cannot re-render (and disable the button) between the two.
      act(() => {
        form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      });
      await act(() => Promise.resolve());

      await waitFor(() =>
        expect(
          within(dialog).getByRole("button", { name: "Lagrer …" }),
        ).toBeDisabled(),
      );
      expect(postMock).toHaveBeenCalledTimes(1);
      expect(
        within(dialog).getByRole("button", { name: "Lagrer …" }),
      ).toBeDisabled();
    });

    it("keeps the prefilled name when the selected Manuelt tab is clicked again", async () => {
      const dialog = await openLunch();
      await noMatch(dialog);
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Registrer selv" }),
      );

      fireEvent.click(within(dialog).getByRole("tab", { name: "Manuelt" }));

      expect(within(dialog).getByLabelText("Navn")).toHaveValue("xyzq");
      expect(
        within(dialog).getByLabelText("Kalorier per 100 g (kcal)"),
      ).toHaveFocus();
    });

    it("after create, Tilbake til søket shows Søk with the new item's name searched", async () => {
      const dialog = await openManual();
      type(dialog, "Navn", "Mormors lefse");
      type(dialog, "Kalorier per 100 g (kcal)", "320");
      postMock.mockResolvedValue({ data: LEFSE, error: undefined });
      searchResults = [LEFSE];
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Lagre matvare" }),
      );
      await within(dialog).findByRole("heading", { name: "Mormors lefse" });

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Tilbake til søket" }),
      );

      expect(within(dialog).getByRole("tab", { name: "Søk" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(within(dialog).getByLabelText("Søk etter matvare")).toHaveValue(
        "Mormors lefse",
      );
      await waitFor(() =>
        expect(getMock).toHaveBeenCalledWith("/api/food/items", {
          params: { query: { q: "Mormors lefse" } },
        }),
      );
      expect(
        await within(dialog).findByRole("option", { name: /Mormors lefse/ }),
      ).toBeInTheDocument();
    });

    it("shows a create error without fields as an alert and stays on the form", async () => {
      const dialog = await openManual();
      type(dialog, "Navn", "Mormors lefse");
      type(dialog, "Kalorier per 100 g (kcal)", "320");
      postMock.mockResolvedValue({
        data: undefined,
        error: {
          error: {
            code: "internal_error",
            message: "Noe gikk galt. Prøv igjen om litt.",
          },
        },
      });

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Lagre matvare" }),
      );

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Noe gikk galt. Prøv igjen om litt.",
      );
      expect(
        within(dialog).queryByLabelText("Mengde (g)"),
      ).not.toBeInTheDocument();
      expect(
        within(dialog).getByRole("button", { name: "Lagre matvare" }),
      ).toBeEnabled();
    });
  });

  describe("barcode (story 3.3)", () => {
    const MILK_CODE = "7038010000980";
    const TINE_MILK = {
      id: "00000000-0000-4000-8000-000000000004",
      name: "TINE Lettmelk",
      source: "off",
      kcal_per_100g: 42,
      protein_g: null,
      carbs_g: null,
      fat_g: null,
      serving_size_g: null,
      barcode: MILK_CODE,
    };
    const NOT_FOUND_CODE = "7000000000003";

    function apiError(code: string, message: string) {
      return { data: undefined, error: { error: { code, message } } };
    }

    async function openBarcode() {
      const dialog = await openLunch();
      fireEvent.click(
        within(dialog).getByRole("tab", { name: "Skriv strekkode" }),
      );
      return dialog;
    }

    function find(dialog: HTMLElement, code: string) {
      fireEvent.change(within(dialog).getByLabelText("Strekkode"), {
        target: { value: code },
      });
      fireEvent.click(within(dialog).getByRole("button", { name: "Finn varen" }));
    }

    function barcodeCalls() {
      return getMock.mock.calls.filter(
        ([path]) => path === "/api/food/barcode/{code}",
      );
    }

    it("focuses the field and never looks up while typing", async () => {
      const dialog = await openBarcode();
      const input = within(dialog).getByLabelText("Strekkode");

      expect(input).toHaveFocus();
      fireEvent.change(input, { target: { value: MILK_CODE } });
      await act(() => Promise.resolve());

      expect(barcodeCalls()).toHaveLength(0);
    });

    it.each(["12345", "7038010000981", "70380100009a0"])(
      "shows a message under the field for %s and asks nobody",
      async (code) => {
        const dialog = await openBarcode();

        find(dialog, code);

        const input = within(dialog).getByLabelText("Strekkode");
        expect(input).toHaveAccessibleDescription(
          "Sjekk at strekkoden har 8 eller 13 siffer.",
        );
        expect(input).toHaveAttribute("aria-invalid", "true");
        expect(input).toHaveFocus();
        expect(barcodeCalls()).toHaveLength(0);
      },
    );

    it("shows the backend's invalid_barcode message under the field", async () => {
      barcodeAnswer = apiError(
        "invalid_barcode",
        "Sjekk at strekkoden har 8 eller 13 siffer.",
      );
      const dialog = await openBarcode();

      find(dialog, MILK_CODE);

      await waitFor(() =>
        expect(
          within(dialog).getByLabelText("Strekkode"),
        ).toHaveAccessibleDescription("Sjekk at strekkoden har 8 eller 13 siffer."),
      );
      expect(
        within(dialog).queryByRole("button", { name: "Registrer selv" }),
      ).not.toBeInTheDocument();
    });

    it("opens the amount picker for a found item with the OFF attribution and logs it", async () => {
      barcodeAnswer = { data: TINE_MILK, error: undefined };
      postMock.mockImplementation(() => {
        currentDay = day([
          { name: "TINE Lettmelk", meal: "lunch", grams: 200, kcal: 84 },
        ]);
        return Promise.resolve({
          data: { ...currentDay.meals[1].entries[0] },
          error: undefined,
        });
      });
      const dialog = await openBarcode();

      find(dialog, "7038 0100 0098 0");

      expect(
        await within(dialog).findByRole("heading", { name: "TINE Lettmelk" }),
      ).toBeInTheDocument();
      expect(getMock).toHaveBeenCalledWith("/api/food/barcode/{code}", {
        params: { path: { code: MILK_CODE } },
      });
      expect(
        within(dialog).getByText(/Data fra/),
      ).toHaveTextContent("Data fra Open Food Facts");
      expect(within(dialog).getByLabelText("Måltid")).toHaveValue("lunch");

      fireEvent.change(within(dialog).getByLabelText("Mengde (g)"), {
        target: { value: "200" },
      });
      expect(within(dialog).getByTestId("kcal-preview")).toHaveTextContent(
        "84 kcal",
      );
      fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

      await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
      expect(postMock).toHaveBeenCalledWith("/api/food/entries", {
        body: {
          food_item_id: TINE_MILK.id,
          date: TODAY,
          meal: "lunch",
          grams: 200,
        },
      });
      await waitFor(() =>
        expect(screen.getByTestId("meal-lunch-total")).toHaveTextContent(
          "84 kcal",
        ),
      );
    });

    it("shows no OFF attribution for an item from another source", async () => {
      barcodeAnswer = {
        data: { ...TINE_MILK, source: "user", name: "Min melk" },
        error: undefined,
      };
      const dialog = await openBarcode();

      find(dialog, MILK_CODE);

      await within(dialog).findByRole("heading", { name: "Min melk" });
      expect(within(dialog).queryByText(/Data fra/)).not.toBeInTheDocument();
    });

    it.each([
      [
        "barcode_not_found",
        "Vi fant ikke denne varen. Vil du registrere den selv?",
      ],
      [
        "off_unavailable",
        "Vi får ikke kontakt med Open Food Facts nå. Du kan registrere varen selv.",
      ],
    ])(
      "%s offers Registrer selv with the barcode prefilled",
      async (code, message) => {
        barcodeAnswer = apiError(code, message);
        const dialog = await openBarcode();

        find(dialog, NOT_FOUND_CODE);

        expect(await within(dialog).findByRole("status")).toHaveTextContent(
          message,
        );
        fireEvent.click(
          within(dialog).getByRole("button", { name: "Registrer selv" }),
        );

        expect(within(dialog).getByRole("tab", { name: "Manuelt" })).toHaveAttribute(
          "aria-selected",
          "true",
        );
        expect(within(dialog).getByLabelText("Strekkode (valgfritt)")).toHaveValue(
          NOT_FOUND_CODE,
        );
        expect(within(dialog).getByLabelText("Navn")).toHaveValue("");
        expect(within(dialog).getByLabelText("Navn")).toHaveFocus();
      },
    );

    it("saves the own item with the prefilled barcode", async () => {
      barcodeAnswer = apiError(
        "barcode_not_found",
        "Vi fant ikke denne varen. Vil du registrere den selv?",
      );
      const dialog = await openBarcode();
      find(dialog, NOT_FOUND_CODE);
      fireEvent.click(
        await within(dialog).findByRole("button", { name: "Registrer selv" }),
      );
      fireEvent.change(within(dialog).getByLabelText("Navn"), {
        target: { value: "Ny vare" },
      });
      fireEvent.change(
        within(dialog).getByLabelText("Kalorier per 100 g (kcal)"),
        { target: { value: "120" } },
      );
      postMock.mockResolvedValue({
        data: {
          ...TINE_MILK,
          name: "Ny vare",
          source: "user",
          kcal_per_100g: 120,
          barcode: NOT_FOUND_CODE,
        },
        error: undefined,
      });

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Lagre matvare" }),
      );

      await within(dialog).findByRole("heading", { name: "Ny vare" });
      expect(postMock).toHaveBeenCalledWith("/api/food/items", {
        body: {
          name: "Ny vare",
          kcal_per_100g: 120,
          protein_g: null,
          carbs_g: null,
          fat_g: null,
          serving_size_g: null,
          barcode: NOT_FOUND_CODE,
        },
      });
    });

    it("validates the barcode in the own-food form", async () => {
      const dialog = await openLunch();
      fireEvent.click(within(dialog).getByRole("tab", { name: "Manuelt" }));
      fireEvent.change(within(dialog).getByLabelText("Navn"), {
        target: { value: "Lefse" },
      });
      fireEvent.change(
        within(dialog).getByLabelText("Kalorier per 100 g (kcal)"),
        { target: { value: "300" } },
      );
      fireEvent.change(within(dialog).getByLabelText("Strekkode (valgfritt)"), {
        target: { value: "12345" },
      });

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Lagre matvare" }),
      );

      expect(
        within(dialog).getByText("Sjekk at strekkoden har 8 eller 13 siffer."),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByLabelText("Strekkode (valgfritt)"),
      ).toHaveFocus();
      expect(postMock).not.toHaveBeenCalled();
    });

    it("shows other lookup errors as an alert without Registrer selv", async () => {
      barcodeAnswer = apiError(
        "internal_error",
        "Noe gikk galt. Prøv igjen om litt.",
      );
      const dialog = await openBarcode();

      find(dialog, MILK_CODE);

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Noe gikk galt. Prøv igjen om litt.",
      );
      expect(
        within(dialog).queryByRole("button", { name: "Registrer selv" }),
      ).not.toBeInTheDocument();
    });

    it("shows the OFF attribution in search only when a result comes from OFF", async () => {
      const dialog = await openLunch();
      const input = within(dialog).getByLabelText("Søk etter matvare");
      fireEvent.change(input, { target: { value: "havre" } });
      await within(dialog).findByRole("option", { name: /Havremel/ });
      expect(within(dialog).queryByText(/Data fra/)).not.toBeInTheDocument();

      searchResults = [HAVREMEL, TINE_MILK];
      fireEvent.change(input, { target: { value: "melk" } });

      await within(dialog).findByRole("option", { name: /TINE Lettmelk/ });
      expect(within(dialog).getByText(/Data fra/)).toHaveTextContent(
        "Data fra Open Food Facts",
      );
    });

    it("goes back from the amount picker to Skriv strekkode", async () => {
      barcodeAnswer = { data: TINE_MILK, error: undefined };
      const dialog = await openBarcode();
      find(dialog, MILK_CODE);
      await within(dialog).findByRole("heading", { name: "TINE Lettmelk" });

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Tilbake til strekkode" }),
      );

      expect(
        within(dialog).getByRole("tab", { name: "Skriv strekkode" }),
      ).toHaveAttribute("aria-selected", "true");
      expect(within(dialog).getByLabelText("Strekkode")).toHaveValue(MILK_CODE);
    });

    describe("camera (story 3.8)", () => {
      const realSecure = Object.getOwnPropertyDescriptor(
        window,
        "isSecureContext",
      );

      function enableCamera() {
        Object.defineProperty(window, "isSecureContext", {
          configurable: true,
          value: true,
        });
        Object.defineProperty(navigator, "mediaDevices", {
          configurable: true,
          value: { getUserMedia: vi.fn() },
        });
      }

      beforeEach(() => {
        quagga.initError = null;
        quagga.detected = null;
        quagga.init.mockClear();
        quagga.start.mockClear();
        quagga.stop.mockClear();
        quagga.onDetected.mockClear();
        quagga.offDetected.mockClear();
        enableCamera();
      });

      afterEach(() => {
        if (realSecure) Object.defineProperty(window, "isSecureContext", realSecure);
        else delete (window as { isSecureContext?: boolean }).isSecureContext;
        delete (navigator as { mediaDevices?: unknown }).mediaDevices;
      });

      async function startScan(dialog: HTMLElement) {
        fireEvent.click(
          within(dialog).getByRole("button", { name: "Skann med kamera" }),
        );
        await waitFor(() => expect(quagga.start).toHaveBeenCalled());
      }

      function read(code: string) {
        act(() => quagga.detected?.({ codeResult: { code } }));
      }

      it("hides the button without getUserMedia or a secure context", async () => {
        delete (navigator as { mediaDevices?: unknown }).mediaDevices;
        const dialog = await openBarcode();
        expect(
          within(dialog).queryByRole("button", { name: "Skann med kamera" }),
        ).not.toBeInTheDocument();
      });

      it("hides the button outside a secure context", async () => {
        Object.defineProperty(window, "isSecureContext", {
          configurable: true,
          value: false,
        });
        const dialog = await openBarcode();
        expect(
          within(dialog).queryByRole("button", { name: "Skann med kamera" }),
        ).not.toBeInTheDocument();
      });

      it("starts the rear camera with the EAN readers and shows the status", async () => {
        const dialog = await openBarcode();
        await startScan(dialog);

        const [config] = quagga.init.mock.calls[0];
        // The target is compared by identity; a deep compare walks React's fiber graph.
        expect(config.inputStream.target).toBe(
          within(dialog).getByTestId("camera-viewport"),
        );
        expect(config.inputStream.type).toBe("LiveStream");
        expect(config.inputStream.constraints).toEqual({
          facingMode: "environment",
        });
        expect(config.decoder.readers).toEqual(["ean_reader", "ean_8_reader"]);
        expect(config.frequency).toBe(10);
        expect(within(dialog).getByRole("button", { name: "Avbryt" })).toHaveFocus();
        expect(
          await within(dialog).findByText("Hold strekkoden foran kameraet."),
        ).toHaveAttribute("aria-live", "polite");
      });

      it("looks up a code read twice in a row and opens the amount picker", async () => {
        barcodeAnswer = { data: TINE_MILK, error: undefined };
        const dialog = await openBarcode();
        await startScan(dialog);

        read(MILK_CODE);
        expect(barcodeCalls()).toHaveLength(0);
        read(MILK_CODE);

        expect(
          await within(dialog).findByRole("heading", { name: "TINE Lettmelk" }),
        ).toBeInTheDocument();
        expect(quagga.stop).toHaveBeenCalled();
        expect(quagga.offDetected).toHaveBeenCalled();
        expect(barcodeCalls()).toHaveLength(1);
        expect(getMock).toHaveBeenCalledWith("/api/food/barcode/{code}", {
          params: { path: { code: MILK_CODE } },
        });
        fireEvent.click(
          within(dialog).getByRole("button", { name: "Tilbake til strekkode" }),
        );
        expect(within(dialog).getByLabelText("Strekkode")).toHaveValue(MILK_CODE);
      });

      it("offers Registrer selv for a scanned code that is not found", async () => {
        barcodeAnswer = apiError(
          "barcode_not_found",
          "Vi fant ikke denne varen. Vil du registrere den selv?",
        );
        const dialog = await openBarcode();
        await startScan(dialog);

        read(NOT_FOUND_CODE);
        read(NOT_FOUND_CODE);

        expect(await within(dialog).findByRole("status")).toHaveTextContent(
          "Vi fant ikke denne varen. Vil du registrere den selv?",
        );
        expect(within(dialog).getByLabelText("Strekkode")).toHaveValue(
          NOT_FOUND_CODE,
        );
        expect(
          within(dialog).queryByTestId("camera-viewport"),
        ).not.toBeInTheDocument();
        fireEvent.click(
          within(dialog).getByRole("button", { name: "Registrer selv" }),
        );
        expect(within(dialog).getByLabelText("Strekkode (valgfritt)")).toHaveValue(
          NOT_FOUND_CODE,
        );
      });

      it("ignores single, invalid and changing reads and keeps scanning", async () => {
        const dialog = await openBarcode();
        await startScan(dialog);

        read(MILK_CODE);
        read("7038010000981"); // bad check digit, ignored
        read("12345");
        read(NOT_FOUND_CODE); // a different code starts over
        read(MILK_CODE);
        await act(() => Promise.resolve());

        expect(barcodeCalls()).toHaveLength(0);
        expect(quagga.stop).not.toHaveBeenCalled();
        expect(within(dialog).getByTestId("camera-viewport")).toBeInTheDocument();
      });

      it.each([
        [
          Object.assign(new Error("denied"), { name: "NotAllowedError" }),
          "Du har ikke gitt tilgang til kameraet. Skriv inn tallene under strekene i stedet.",
        ],
        [
          Object.assign(new Error("busy"), { name: "NotReadableError" }),
          "Kameraet virker ikke akkurat nå. Skriv inn tallene under strekene i stedet.",
        ],
      ])("shows a message and focuses the field when start fails (%s)", async (error, message) => {
        quagga.initError = error;
        const dialog = await openBarcode();

        fireEvent.click(
          within(dialog).getByRole("button", { name: "Skann med kamera" }),
        );

        expect(await within(dialog).findByRole("alert")).toHaveTextContent(message);
        expect(
          within(dialog).queryByTestId("camera-viewport"),
        ).not.toBeInTheDocument();
        expect(within(dialog).getByLabelText("Strekkode")).toHaveFocus();
        expect(quagga.start).not.toHaveBeenCalled();
      });

      it("Avbryt stops the camera and returns focus to the scan button", async () => {
        const dialog = await openBarcode();
        await startScan(dialog);

        fireEvent.click(within(dialog).getByRole("button", { name: "Avbryt" }));

        expect(quagga.stop).toHaveBeenCalled();
        expect(
          within(dialog).queryByTestId("camera-viewport"),
        ).not.toBeInTheDocument();
        expect(
          within(dialog).getByRole("button", { name: "Skann med kamera" }),
        ).toHaveFocus();
      });

      it("stops the camera when the tab changes", async () => {
        const dialog = await openBarcode();
        await startScan(dialog);

        fireEvent.click(within(dialog).getByRole("tab", { name: "Søk" }));

        expect(quagga.stop).toHaveBeenCalled();
      });

      it("stops the camera when the sheet closes", async () => {
        const dialog = await openBarcode();
        await startScan(dialog);

        act(() => (dialog as HTMLDialogElement).close());

        await waitFor(() => expect(quagga.stop).toHaveBeenCalled());
      });
    });
  });

  describe("recent foods (story 3.4)", () => {
    const RECENT_OATS = { ...HAVREMEL, last_grams: 150, last_meal: "lunch" };
    const RECENT_MILK = {
      ...MILK,
      last_grams: 1000,
      last_meal: "breakfast",
    };

    function recentCalls() {
      return getMock.mock.calls.filter(([path]) => path === "/api/food/recent");
    }

    async function openFrom(buttonName: string) {
      renderDay();
      // The page loads the recent list, so the sheet knows its first tab.
      await waitFor(() => expect(recentCalls()).not.toHaveLength(0));
      fireEvent.click(await screen.findByRole("button", { name: buttonName }));
      const dialog = screen.getByRole("dialog", { name: "Legg til mat" });
      await waitFor(() =>
        expect(
          within(dialog).getByRole("tab", { name: "Nylig brukt" }),
        ).toHaveAttribute("aria-selected", "true"),
      );
      return dialog;
    }

    it("shows a new user the empty message and a way to Søk", async () => {
      const dialog = await openLunch();
      fireEvent.click(within(dialog).getByRole("tab", { name: "Nylig brukt" }));

      expect(
        await within(dialog).findByText("Du har ikke logget noe ennå."),
      ).toBeInTheDocument();
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Søk etter mat" }),
      );

      expect(within(dialog).getByRole("tab", { name: "Søk" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(within(dialog).getByLabelText("Søk etter matvare")).toHaveFocus();
    });

    it("opens on Nylig brukt with each item's last grams and Meal, newest first", async () => {
      recentFoods = [RECENT_OATS, RECENT_MILK];
      const dialog = await openFrom("Legg til i Lunsj");

      const rows = within(
        within(dialog).getByRole("list", { name: "Nylig brukt" }),
      ).getAllByRole("button");
      expect(rows.map((row) => row.textContent)).toEqual([
        "Havremel150 g · Lunsj",
        "Helmelk1 000 g · Frokost",
      ]);
      expect(rows[0]).toHaveFocus();
      expect(
        within(dialog).queryByLabelText("Søk etter matvare"),
      ).not.toBeInTheDocument();
    });

    it("logs a recent food in three taps: + Legg til, the item, Lagre", async () => {
      recentFoods = [RECENT_OATS];
      const dialog = await openFrom("Legg til i Lunsj");

      fireEvent.click(within(dialog).getByRole("button", { name: /Havremel/ }));
      // A tap only opens the amount picker; nothing is saved yet.
      expect(postMock).not.toHaveBeenCalled();
      expect(within(dialog).getByLabelText("Mengde (g)")).toHaveValue("150");
      expect(within(dialog).getByLabelText("Måltid")).toHaveValue("lunch");

      const before = recentCalls().length;
      postMock.mockImplementation(() => {
        currentDay = day([
          { name: "Havremel", meal: "lunch", grams: 150, kcal: 553.5 },
        ]);
        return Promise.resolve({
          data: { ...currentDay.meals[1].entries[0] },
          error: undefined,
        });
      });
      fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

      await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
      expect(postMock).toHaveBeenCalledWith("/api/food/entries", {
        body: {
          food_item_id: HAVREMEL.id,
          date: TODAY,
          meal: "lunch",
          grams: 150,
        },
      });
      // Saving refreshes the recent list.
      await waitFor(() => expect(recentCalls().length).toBeGreaterThan(before));
    });

    it("uses the Meal row the sheet was opened from", async () => {
      recentFoods = [RECENT_OATS];
      const dialog = await openFrom("Legg til i Middag");

      fireEvent.click(within(dialog).getByRole("button", { name: /Havremel/ }));

      expect(within(dialog).getByLabelText("Mengde (g)")).toHaveValue("150");
      expect(within(dialog).getByLabelText("Måltid")).toHaveValue("dinner");
    });

    it("uses the item's last Meal from Logg mat", async () => {
      // 18:00 in Oslo: Logg mat alone would choose Middag.
      vi.setSystemTime(new Date("2026-11-16T17:00:00Z"));
      recentFoods = [RECENT_OATS];
      const dialog = await openFrom("Logg mat");

      fireEvent.click(within(dialog).getByRole("button", { name: /Havremel/ }));

      expect(within(dialog).getByLabelText("Mengde (g)")).toHaveValue("150");
      expect(within(dialog).getByLabelText("Måltid")).toHaveValue("lunch");
    });

    it.each([
      [
        "typing",
        (input: HTMLElement) =>
          fireEvent.change(input, { target: { value: "mel" } }),
        "mel",
      ],
      ["a click", (input: HTMLElement) => fireEvent.pointerDown(input), ""],
    ])(
      "stays on Søk after %s when the recent list arrives late",
      async (_, interact, value) => {
        let resolve: (value: unknown) => void = () => {};
        recentAnswer = () => new Promise((done) => (resolve = done));
        const dialog = await openLunch();
        const input = within(dialog).getByLabelText("Søk etter matvare");

        interact(input);
        await act(async () => {
          resolve({ data: [RECENT_OATS], error: undefined });
        });
        // Let the list land: the Nylig brukt panel would mount if the tab switched.
        await act(() => new Promise((done) => setTimeout(done, 50)));

        expect(within(dialog).getByRole("tab", { name: "Søk" })).toHaveAttribute(
          "aria-selected",
          "true",
        );
        expect(within(dialog).getByLabelText("Søk etter matvare")).toBe(input);
        expect(input).toHaveValue(value);
        expect(
          within(dialog).queryByRole("list", { name: "Nylig brukt" }),
        ).not.toBeInTheDocument();
      },
    );

    it("moves to Nylig brukt and its first row when the list arrives before any interaction", async () => {
      let resolve: (value: unknown) => void = () => {};
      recentAnswer = () => new Promise((done) => (resolve = done));
      const dialog = await openLunch();

      await act(async () => {
        resolve({ data: [RECENT_OATS], error: undefined });
      });

      await waitFor(() =>
        expect(
          within(dialog).getByRole("tab", { name: "Nylig brukt" }),
        ).toHaveAttribute("aria-selected", "true"),
      );
      expect(
        within(dialog).getByRole("button", { name: /Havremel/ }),
      ).toHaveFocus();
    });

    it("applies the first-tab rule again after the sheet is closed and reopened", async () => {
      recentFoods = [RECENT_OATS];
      const dialog = await openFrom("Legg til i Lunsj");
      fireEvent.click(within(dialog).getByRole("tab", { name: "Søk" }));
      fireEvent.click(within(dialog).getByRole("button", { name: "Lukk" }));
      expect(dialog).not.toHaveAttribute("open");

      fireEvent.click(screen.getByRole("button", { name: "Legg til i Lunsj" }));

      expect(
        within(dialog).getByRole("tab", { name: "Nylig brukt" }),
      ).toHaveAttribute("aria-selected", "true");
      expect(
        within(dialog).getByRole("button", { name: /Havremel/ }),
      ).toHaveFocus();
    });

    it("prefills 1 000 g as a valid amount and saves 1000", async () => {
      recentFoods = [RECENT_MILK];
      const dialog = await openFrom("Legg til i Frokost");
      fireEvent.click(within(dialog).getByRole("button", { name: /Helmelk/ }));

      const grams = within(dialog).getByLabelText("Mengde (g)");
      expect(grams).toHaveValue("1 000");
      expect(grams).not.toHaveAttribute("aria-invalid");
      expect(within(dialog).getByTestId("kcal-preview")).toHaveTextContent(
        "630 kcal",
      );
      postMock.mockResolvedValue({
        data: {
          id: "e1",
          food_item_id: MILK.id,
          name: "Helmelk",
          date: TODAY,
          meal: "breakfast",
          grams: 1000,
          kcal_per_100g_snapshot: 63,
          kcal: 630,
          created_at: "2026-11-16T11:00:00Z",
        },
        error: undefined,
      });
      fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

      await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
      expect(postMock).toHaveBeenCalledWith("/api/food/entries", {
        body: {
          food_item_id: MILK.id,
          date: TODAY,
          meal: "breakfast",
          grams: 1000,
        },
      });
    });

    it("shows an error with Prøv igjen and Søk etter mat when the list cannot load", async () => {
      recentAnswer = () =>
        Promise.resolve({
          data: undefined,
          error: {
            error: {
              code: "server_error",
              message: "Vi fikk ikke kontakt med serveren. Prøv igjen.",
            },
          },
        });
      const dialog = await openLunch();
      fireEvent.click(within(dialog).getByRole("tab", { name: "Nylig brukt" }));

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Vi fikk ikke kontakt med serveren.",
      );
      const before = recentCalls().length;
      fireEvent.click(within(dialog).getByRole("button", { name: "Prøv igjen" }));
      await waitFor(() => expect(recentCalls().length).toBeGreaterThan(before));

      fireEvent.click(
        within(dialog).getByRole("button", { name: "Søk etter mat" }),
      );
      expect(within(dialog).getByRole("tab", { name: "Søk" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });

    it("lets the prefilled amount be changed and goes back to Nylig brukt", async () => {
      recentFoods = [RECENT_OATS];
      const dialog = await openFrom("Legg til i Lunsj");
      fireEvent.click(within(dialog).getByRole("button", { name: /Havremel/ }));

      fireEvent.change(within(dialog).getByLabelText("Mengde (g)"), {
        target: { value: "200" },
      });
      expect(within(dialog).getByTestId("kcal-preview")).toHaveTextContent(
        "738 kcal",
      );
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Tilbake til nylig brukt" }),
      );

      expect(
        within(dialog).getByRole("tab", { name: "Nylig brukt" }),
      ).toHaveAttribute("aria-selected", "true");
    });
  });
});

describe("servings (story 3.5)", () => {
  const LEVERPOSTEI = {
    ...HAVREMEL,
    id: "00000000-0000-4000-8000-000000000035",
    name: "Stabburet Leverpostei",
    source: "off",
    kcal_per_100g: 225,
    serving_size_g: 20,
  };

  it("offers Gram and Porsjoner when the item has a serving size, and saves grams", async () => {
    searchResults = [LEVERPOSTEI];
    postMock.mockResolvedValue({ data: {}, error: undefined });
    const dialog = await openLunch();
    await searchAndPick(dialog, "lever", "Stabburet Leverpostei");

    const radio = within(dialog).getByRole("radio", { name: "Porsjoner" });
    fireEvent.click(radio);
    fireEvent.pointerUp(radio.closest("label")!);
    const field = within(dialog).getByLabelText("Antall porsjoner (1 porsjon = 20 g)");
    // The default 100 g becomes 5 servings of 20 g.
    expect(field).toHaveValue("5");
    await waitFor(() => expect(field).toHaveFocus());

    fireEvent.change(field, { target: { value: "1,5" } });
    expect(within(dialog).getByTestId("servings-grams")).toHaveTextContent("= 30 g");
    expect(within(dialog).getByTestId("kcal-preview")).toHaveTextContent("68 kcal");

    fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        "/api/food/entries",
        expect.objectContaining({
          body: expect.objectContaining({ grams: 30, meal: "lunch" }),
        }),
      ),
    );
  });

  it("shows grams only when the item has no serving size", async () => {
    const dialog = await openLunch();
    await searchAndPick(dialog, "mel", "Havremel");
    expect(within(dialog).queryByRole("radio", { name: "Porsjoner" })).toBeNull();
    expect(within(dialog).getByLabelText("Mengde (g)")).toBeInTheDocument();
  });

  it("rejects too many servings and sends nothing", async () => {
    searchResults = [{ ...LEVERPOSTEI, serving_size_g: 400 }];
    const dialog = await openLunch();
    await searchAndPick(dialog, "lever", "Stabburet Leverpostei");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Porsjoner" }));
    const field = within(dialog).getByLabelText("Antall porsjoner (1 porsjon = 400 g)");
    fireEvent.change(field, { target: { value: "13" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));
    expect(
      await within(dialog).findByText("Det blir mer enn 5 000 g. Velg færre porsjoner."),
    ).toBeInTheDocument();
    expect(postMock).not.toHaveBeenCalled();
  });

  it("keeps the amount when switching unit, and arrow keys stay in the group", async () => {
    searchResults = [LEVERPOSTEI];
    const dialog = await openLunch();
    await searchAndPick(dialog, "lever", "Stabburet Leverpostei");
    fireEvent.change(within(dialog).getByLabelText("Mengde (g)"), { target: { value: "60" } });

    const servingsRadio = within(dialog).getByRole("radio", { name: "Porsjoner" });
    servingsRadio.focus();
    fireEvent.click(servingsRadio);
    expect(within(dialog).getByLabelText("Antall porsjoner (1 porsjon = 20 g)")).toHaveValue("3");
    expect(servingsRadio).toHaveFocus();

    fireEvent.change(within(dialog).getByLabelText("Antall porsjoner (1 porsjon = 20 g)"), {
      target: { value: "2" },
    });
    fireEvent.click(within(dialog).getByRole("radio", { name: "Gram" }));
    expect(within(dialog).getByLabelText("Mengde (g)")).toHaveValue("40");
  });
});

describe("edit or delete an entry (story 3.6)", () => {
  const ENTRY_ID = "entry-1";
  const MILK_ENTRY: Entry = {
    id: ENTRY_ID,
    name: "Helmelk",
    meal: "lunch",
    grams: 150,
    kcal: 94.5,
    kcal_per_100g_snapshot: 63,
  };
  const OATS_ENTRY: Entry = {
    id: "entry-2",
    name: "Havremel",
    meal: "breakfast",
    grams: 100,
    kcal: 369,
    kcal_per_100g_snapshot: 369,
  };
  // The server's entries; PATCH, DELETE and restore change them like the backend.
  let entries: Entry[] = [];
  let deleted: Entry[] = [];

  function entryBody(entry: Entry) {
    return day([entry]).meals.flatMap((meal) => meal.entries)[0];
  }

  function serve() {
    currentDay = day(entries);
    patchMock.mockImplementation(
      (
        _path: string,
        {
          params,
          body,
        }: {
          params: { path: { entry_id: string } };
          body: { grams: number; meal: string };
        },
      ) => {
        entries = entries.map((entry) =>
          entry.id === params.path.entry_id
            ? {
                ...entry,
                ...body,
                kcal: (body.grams * (entry.kcal_per_100g_snapshot ?? 0)) / 100,
              }
            : entry,
        );
        currentDay = day(entries);
        const changed = entries.find((e) => e.id === params.path.entry_id)!;
        return Promise.resolve({ data: entryBody(changed), error: undefined });
      },
    );
    deleteMock.mockImplementation(
      (
        _path: string,
        { params }: { params: { path: { entry_id: string } } },
      ) => {
        deleted.push(...entries.filter((e) => e.id === params.path.entry_id));
        entries = entries.filter((e) => e.id !== params.path.entry_id);
        currentDay = day(entries);
        return Promise.resolve({ data: undefined, error: undefined });
      },
    );
    postMock.mockImplementation(
      (
        path: string,
        { params }: { params: { path: { entry_id: string } } },
      ) => {
        if (path !== "/api/food/entries/{entry_id}/restore")
          return Promise.resolve({ data: undefined, error: { error: {} } });
        const back = deleted.find((e) => e.id === params.path.entry_id)!;
        deleted = deleted.filter((e) => e !== back);
        entries = [...entries, back];
        currentDay = day(entries);
        return Promise.resolve({ data: entryBody(back), error: undefined });
      },
    );
  }

  async function openEntry(name: string) {
    renderDay();
    fireEvent.click(
      await screen.findByRole("button", {
        name: new RegExp(`^Endre ${name},`),
      }),
    );
    return screen.getByRole("dialog", { name: "Endre" });
  }

  beforeEach(() => {
    entries = [MILK_ENTRY, OATS_ENTRY];
    deleted = [];
    serve();
  });

  it("opens Endre with the entry's grams and Meal prefilled", async () => {
    const dialog = await openEntry("Helmelk");

    const field = within(dialog).getByLabelText("Mengde (g)");
    expect(field).toHaveValue("150");
    await waitFor(() => expect(field).toHaveFocus());
    expect(within(dialog).getByLabelText("Måltid")).toHaveValue("lunch");
    expect(within(dialog).getByTestId("kcal-preview")).toHaveTextContent(
      "95 kcal",
    );
    expect(
      within(dialog).getByRole("button", { name: "Lagre endringene" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Slett" }),
    ).toBeInTheDocument();
    // No search and no method picker in edit mode.
    expect(within(dialog).queryByRole("tablist")).toBeNull();
  });

  it("saves new grams; Meal and day totals rise by 31.5 kcal without reload", async () => {
    const dialog = await openEntry("Helmelk");
    expect(screen.getByTestId("meal-lunch-total")).toHaveTextContent("95 kcal");
    expect(screen.getByTestId("day-total")).toHaveTextContent("464 kcal");
    const recentCalls = () =>
      getMock.mock.calls.filter(([path]) => path === "/api/food/recent").length;
    const recentBefore = recentCalls();

    fireEvent.change(within(dialog).getByLabelText("Mengde (g)"), {
      target: { value: "200" },
    });
    // The preview uses the entry's snapshot (63 kcal per 100 g).
    expect(within(dialog).getByTestId("kcal-preview")).toHaveTextContent(
      "126 kcal",
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Lagre endringene" }),
    );

    await waitFor(() =>
      expect(screen.getByTestId("meal-lunch-total")).toHaveTextContent(
        "126 kcal",
      ),
    );
    expect(screen.getByTestId("day-total")).toHaveTextContent("495 kcal");
    expect(patchMock).toHaveBeenCalledWith("/api/food/entries/{entry_id}", {
      params: { path: { entry_id: ENTRY_ID } },
      body: { grams: 200, meal: "lunch" },
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(recentCalls()).toBeGreaterThan(recentBefore);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /^Endre Helmelk/ }),
      ).toHaveFocus(),
    );
  });

  it("moves the entry to another Meal", async () => {
    const dialog = await openEntry("Helmelk");
    fireEvent.change(within(dialog).getByLabelText("Måltid"), {
      target: { value: "dinner" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Lagre endringene" }),
    );

    await waitFor(() =>
      expect(screen.getByTestId("meal-dinner-total")).toHaveTextContent(
        "95 kcal",
      ),
    );
    expect(screen.getByTestId("meal-lunch-total")).toHaveTextContent("0 kcal");
    expect(patchMock).toHaveBeenCalledWith(
      "/api/food/entries/{entry_id}",
      expect.objectContaining({ body: { grams: 150, meal: "dinner" } }),
    );
  });

  it("shows a grams error from the API and stays open", async () => {
    patchMock.mockResolvedValue({
      data: undefined,
      error: {
        error: {
          code: "validation_error",
          message: "Sjekk feltene.",
          fields: [
            {
              field: "grams",
              message: "Skriv inn en mengde på høyst 5 000 g.",
            },
          ],
        },
      },
    });
    const dialog = await openEntry("Helmelk");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Lagre endringene" }),
    );

    expect(
      await within(dialog).findByText("Skriv inn en mengde på høyst 5 000 g."),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Endre" })).toBeInTheDocument();
  });

  it("edits in servings and sends grams", async () => {
    entries = [{ ...MILK_ENTRY, serving_size_g: 250 }];
    serve();
    const dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Porsjoner" }));
    const field = within(dialog).getByLabelText(
      "Antall porsjoner (1 porsjon = 250 g)",
    );
    expect(field).toHaveValue("0,6");
    fireEvent.change(field, { target: { value: "2" } });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Lagre endringene" }),
    );

    await waitFor(() =>
      expect(patchMock).toHaveBeenCalledWith(
        "/api/food/entries/{entry_id}",
        expect.objectContaining({ body: { grams: 500, meal: "lunch" } }),
      ),
    );
  });

  it("deletes at once with no confirmation, shows the undo toast, and Angre brings it back", async () => {
    const dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));

    const status = await screen.findByRole("status");
    await waitFor(() =>
      expect(status).toHaveTextContent("Helmelk er slettet."),
    );
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(deleteMock).toHaveBeenCalledWith("/api/food/entries/{entry_id}", {
      params: { path: { entry_id: ENTRY_ID } },
    });
    expect(screen.queryByRole("button", { name: /^Endre Helmelk/ })).toBeNull();
    expect(screen.getByTestId("meal-lunch-total")).toHaveTextContent("0 kcal");
    expect(screen.getByTestId("day-total")).toHaveTextContent("369 kcal");
    // Focus stays on the page: "+ Legg til" in the Meal the entry was in.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Legg til i Lunsj" }),
      ).toHaveFocus(),
    );

    fireEvent.click(within(status).getByRole("button", { name: "Angre" }));

    expect(
      await screen.findByRole("button", { name: /^Endre Helmelk/ }),
    ).toBeInTheDocument();
    expect(postMock).toHaveBeenCalledWith(
      "/api/food/entries/{entry_id}/restore",
      {
        params: { path: { entry_id: ENTRY_ID } },
      },
    );
    expect(screen.getByTestId("meal-lunch-total")).toHaveTextContent("95 kcal");
    expect(screen.queryByTestId("undo-toast")).toBeNull();
  });

  it("hides the toast after 5 seconds; a second delete replaces it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-16T11:00:00Z"));
    let dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));
    expect(await screen.findByTestId("undo-toast")).toHaveTextContent(
      "Helmelk er slettet.",
    );

    act(() => vi.advanceTimersByTime(3000));
    fireEvent.click(screen.getByRole("button", { name: /^Endre Havremel/ }));
    dialog = screen.getByRole("dialog", { name: "Endre" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));
    await waitFor(() =>
      expect(screen.getByTestId("undo-toast")).toHaveTextContent(
        "Havremel er slettet.",
      ),
    );
    expect(screen.getAllByTestId("undo-toast")).toHaveLength(1);

    // The second toast gets its own 5 s.
    act(() => vi.advanceTimersByTime(4900));
    expect(screen.getByTestId("undo-toast")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByTestId("undo-toast")).toBeNull();
    // The live region itself stays, ready for the next message.
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });

  it("shows an alert when Angre fails", async () => {
    const dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));
    const status = await screen.findByRole("status");
    postMock.mockResolvedValue({
      data: undefined,
      error: {
        error: {
          code: "food_entry_not_found",
          message: "Fant ikke denne registreringen.",
        },
      },
    });

    fireEvent.click(
      await within(status).findByRole("button", { name: "Angre" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Vi fikk ikke hentet tilbake Helmelk. Legg den til på nytt med Logg mat.",
    );
    expect(screen.queryByTestId("undo-toast")).toBeNull();
  });

  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => {
      resolve = r;
    });
    return { promise, resolve };
  }

  it("cannot be closed while the delete is in flight, so the toast still shows", async () => {
    const pending = deferred<{ data: undefined; error: undefined }>();
    deleteMock.mockImplementation(
      (_path: string, { params }: { params: { path: { entry_id: string } } }) => {
        entries = entries.filter((e) => e.id !== params.path.entry_id);
        currentDay = day(entries);
        return pending.promise;
      },
    );
    const dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));

    const closeButton = within(dialog).getByRole("button", { name: "Lukk" });
    await waitFor(() => expect(closeButton).toBeDisabled());
    // Esc fires "cancel" on the dialog; it is refused while the delete runs.
    const escape = new Event("cancel", { cancelable: true });
    act(() => {
      dialog.dispatchEvent(escape);
    });
    expect(escape.defaultPrevented).toBe(true);
    expect(screen.getByRole("dialog", { name: "Endre" })).toBeInTheDocument();

    await act(async () => {
      pending.resolve({ data: undefined, error: undefined });
    });

    expect(await screen.findByTestId("undo-toast")).toHaveTextContent(
      "Helmelk er slettet.",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the sheet open with the API's message when delete is refused", async () => {
    deleteMock.mockResolvedValue({
      data: undefined,
      error: {
        error: {
          code: "food_entry_not_found",
          message: "Fant ikke denne registreringen. Last inn siden på nytt.",
        },
      },
    });
    const dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Fant ikke denne registreringen. Last inn siden på nytt.",
    );
    expect(screen.getByRole("dialog", { name: "Endre" })).toBeInTheDocument();
    expect(screen.queryByTestId("undo-toast")).toBeNull();
  });

  it("pauses the 5 s while the toast is hovered or focused", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-16T11:00:00Z"));
    const dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));
    const toast = await screen.findByTestId("undo-toast");

    fireEvent.pointerOver(toast);
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByTestId("undo-toast")).toBeInTheDocument();
    fireEvent.pointerOut(toast, { relatedTarget: document.body });

    const undo = within(toast).getByRole("button", { name: "Angre" });
    act(() => undo.focus());
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByTestId("undo-toast")).toBeInTheDocument();
    act(() => undo.blur());

    act(() => vi.advanceTimersByTime(4800));
    expect(screen.getByTestId("undo-toast")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(300));
    expect(screen.queryByTestId("undo-toast")).toBeNull();
  });

  it("pauses the 5 s while a sheet is open", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-16T11:00:00Z"));
    let dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));
    await screen.findByTestId("undo-toast");

    fireEvent.click(screen.getByRole("button", { name: /^Endre Havremel/ }));
    dialog = screen.getByRole("dialog", { name: "Endre" });
    act(() => vi.advanceTimersByTime(8000));
    expect(screen.getByTestId("undo-toast")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Lukk" }));
    act(() => vi.advanceTimersByTime(5100));
    expect(screen.queryByTestId("undo-toast")).toBeNull();
  });

  it("shows 'Henter tilbake …' while restoring, then focuses the row and announces it", async () => {
    const dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));
    const toast = await screen.findByTestId("undo-toast");
    const pending = deferred<unknown>();
    const restoreImpl = postMock.getMockImplementation()!;
    postMock.mockImplementation((...args: unknown[]) =>
      pending.promise.then(() => restoreImpl(...args)),
    );

    const undo = within(toast).getByRole("button", { name: "Angre" });
    act(() => undo.focus());
    fireEvent.click(undo);

    await waitFor(() => expect(toast).toHaveTextContent("Henter tilbake …"));
    // "Angre" stays in place (and focused) while the restore runs.
    expect(undo).toHaveAttribute("aria-disabled", "true");
    expect(undo).toHaveFocus();
    fireEvent.click(undo);
    expect(postMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve(undefined);
    });

    const row = await screen.findByRole("button", { name: /^Endre Helmelk,/ });
    await waitFor(() => expect(row).toHaveFocus());
    expect(screen.queryByTestId("undo-toast")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Helmelk er tilbake.");
  });

  it("shows an error in the sheet when delete fails", async () => {
    deleteMock.mockRejectedValue(new Error("offline"));
    const dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Vi fikk ikke kontakt med serveren. Prøv igjen.",
    );
    expect(screen.queryByTestId("undo-toast")).toBeNull();
  });

  it("puts the undo toast in a polite live region (story 6.4)", async () => {
    const dialog = await openEntry("Helmelk");
    fireEvent.click(within(dialog).getByRole("button", { name: "Slett" }));

    expectInPoliteLiveRegion(await screen.findByTestId("undo-toast"));
  });
});

describe("sheet and loading accessibility (story 6.4)", () => {
  it("Legg til mat: focus moves in, Esc closes, focus back on the opener", async () => {
    renderDay();
    const opener = await screen.findByRole("button", { name: "Legg til i Lunsj" });

    await expectOpenerSheetFocusCycle(opener, () =>
      screen.getByRole("dialog", { name: "Legg til mat" }),
    );
  });

  it("Legg til mat gives focus back even when the click did not focus the opener", async () => {
    renderDay();
    const opener = await screen.findByRole("button", { name: "Legg til i Middag" });

    await expectOpenerSheetFocusCycleWithoutFocus(opener, () =>
      screen.getByRole("dialog", { name: "Legg til mat" }),
    );
  });

  it("shows skeleton rows, not a spinner, while the day loads", () => {
    getMock.mockReturnValue(new Promise(() => {}));
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <FoodDay />
      </QueryClientProvider>,
    );

    const skeleton = screen.getByTestId("food-day-skeleton");
    expect(skeleton).toHaveAttribute("role", "status");
    expect(skeleton).toHaveAttribute("aria-busy", "true");
    expect(skeleton).toHaveTextContent("Laster dagen …");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
