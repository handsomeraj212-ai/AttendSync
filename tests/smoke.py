"""Run against the built demo: npm run preview -- --port 5173"""
from playwright.sync_api import sync_playwright, expect
import os

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get('CHROMIUM_PATH'),
        headless=True,
        args=['--no-sandbox'],
    )
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    base = os.environ.get('ATTENDSYNC_URL', 'http://127.0.0.1:5173')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(base)

    # 1. HOD Overview
    expect(page.get_by_text('Permission overview', exact=False)).to_be_visible()
    page.screenshot(path='desktop-smoke.png', full_page=True)

    # 2. 5-step Upload Permission workflow with Synthetic Sample
    page.get_by_role('button', name='Upload permission').click()
    page.get_by_role('button', name='Load sample letter').click()
    page.get_by_role('button', name='Preview mapping').click()
    expect(page.get_by_text('3 students · 9 student-period records · 5 class groups', exact=False)).to_be_visible()
    page.get_by_role('button', name='Continue to Publish').click()
    page.get_by_role('checkbox').check()
    page.get_by_role('button', name='Publish permission').click()
    expect(page.get_by_text('Inter-college technical workshop')).to_be_visible()

    # 3. Faculty isolation check
    page.get_by_label('Demo role').select_option('faculty')
    expect(page.get_by_text('Your attendance permissions', exact=False)).to_be_visible()
    expect(page.get_by_text('Prof. Nikhil Verma', exact=False)).to_have_count(0)
    expect(page.get_by_role('button', name='Upload Permission')).to_have_count(0)

    # 4. HOD revocation + audit log
    page.get_by_label('Demo role').select_option('hod')
    page.get_by_role('button', name='Permission History').click()
    page.on('dialog', lambda d: d.accept('Smoke test revocation'))
    page.get_by_role('row').filter(has_text='Inter-college technical workshop').get_by_role('button', name='Revoke').click()
    expect(page.get_by_role('row').filter(has_text='Inter-college technical workshop').get_by_text('revoked')).to_be_visible()
    page.get_by_role('button', name='Audit Logs').click()
    expect(page.get_by_text('Revoked', exact=True).first).to_be_visible()

    # 5. Admin Excel Import round-trip
    page.get_by_label('Demo role').select_option('admin')
    page.get_by_role('button', name='Excel Data Import').click()
    with page.expect_download() as download:
        page.get_by_role('button', name='Full Combined Workbook', exact=False).click()
    download.value.save_as('CYF-smoke-template.xlsx')
    page.locator('input[type=file]').set_input_files('CYF-smoke-template.xlsx')
    page.get_by_role('button', name='Confirm Transactional Import').click()
    expect(page.get_by_text('Workbook imported successfully.')).to_be_visible()

    # 6. Mobile responsiveness check
    page.set_viewport_size({'width': 390, 'height': 844})
    page.reload()
    expect(page.get_by_text('University Operations Overview', exact=False)).to_be_visible()
    page.screenshot(path='mobile-smoke.png', full_page=True)

    assert not errors, errors
    browser.close()
    print('PASS: HOD 5-step publish, CYF mapping, faculty isolation, revocation, audit, Excel round trip, mobile render')
