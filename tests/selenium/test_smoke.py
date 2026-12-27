"""Selenium smoke test (Module 6): add a task and delete it through the browser.

Run with the app already up:
    pip install -r tests/selenium/requirements.txt
    BASE_URL=http://localhost:8080 pytest tests/selenium -v
"""
import os
import time

import pytest
from selenium import webdriver
from selenium.common.exceptions import StaleElementReferenceException
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

BASE_URL = os.environ.get("BASE_URL", "http://localhost:8080")


@pytest.fixture
def driver():
    options = webdriver.ChromeOptions()
    options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--window-size=1280,900")
    if os.environ.get("CHROME_PATH"):  # optional: use a specific Chrome binary
        options.binary_location = os.environ["CHROME_PATH"]
    d = webdriver.Chrome(options=options)
    yield d
    d.quit()


def task_items(driver):
    return driver.find_elements(By.CSS_SELECTOR, "[data-testid='task-item']")


def task_titles(driver):
    """Text of every task. The list is redrawn after each change, so retry if an element goes stale."""
    for _ in range(10):
        try:
            return [i.text for i in task_items(driver)]
        except StaleElementReferenceException:
            time.sleep(0.2)
    return []


def click_delete(driver, title):
    for _ in range(20):
        try:
            item = next(i for i in task_items(driver) if title in i.text)
            item.find_element(By.CSS_SELECTOR, "button.delete").click()
            return
        except (StaleElementReferenceException, StopIteration):
            time.sleep(0.25)
    raise AssertionError(f"Could not delete task {title!r}")


def test_page_title(driver):
    driver.get(BASE_URL)
    assert "Task Manager" in driver.title


def test_add_and_delete_task(driver):
    wait = WebDriverWait(driver, 15, ignored_exceptions=[StaleElementReferenceException])
    title = f"Selenium task {int(time.time())}"

    driver.get(BASE_URL)
    box = wait.until(EC.visibility_of_element_located((By.ID, "task-input")))
    box.send_keys(title)
    driver.find_element(By.ID, "add-btn").click()

    # The new task appears in the list
    wait.until(lambda d: any(title in t for t in task_titles(d)))

    # Delete it again
    click_delete(driver, title)
    wait.until(lambda d: all(title not in t for t in task_titles(d)))
