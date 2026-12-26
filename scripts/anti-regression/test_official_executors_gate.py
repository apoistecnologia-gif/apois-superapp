import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
OFFICIAL_EXECUTORS = [
    ".github/workflows/cartography-original-passenger-android.yml",
    ".github/workflows/cartography-original-driver-android.yml",
    ".github/workflows/official-passageiro-hml-apk.yml",
    ".github/workflows/official-motorista-hml-apk.yml",
]


class OfficialExecutorsGateTests(unittest.TestCase):
    def test_all_official_executors_enforce_fail_closed_gate(self):
        for rel in OFFICIAL_EXECUTORS:
            path = ROOT / rel
            self.assertTrue(path.is_file(), f"Executor ausente: {rel}")
            text = path.read_text(encoding="utf-8")
            self.assertIn(
                "guard.py release --baseline CURRENT_BASELINE.json",
                text,
                f"Executor sem trava obrigatoria guard.py release: {rel}",
            )
            self.assertIn(
                "unittest discover -s scripts/anti-regression",
                text,
                f"Executor sem execucao obrigatoria dos testes anti-regressao: {rel}",
            )


if __name__ == "__main__":
    unittest.main()
