"""Draws the test forms (own designs) and writes the list of fields that a scan should find.
Run by hand, never in CI: pip install -r requirements.txt, python forms.py, python photos.py."""
import json, os, reportlab
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
d = os.path.join(os.path.dirname(reportlab.__file__), 'fonts')
for n, f in (('R', 'Vera.ttf'), ('B', 'VeraBd.ttf'), ('I', 'VeraIt.ttf')): pdfmetrics.registerFont(TTFont(n, os.path.join(d, f)))
W, H = A4; L, R = 48, W - 48; KEY = {}
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class Form:
    def __init__(s, name, title, intro, pages=1):
        s.name, s.pages, s.n, s.fields = name, pages, 1, []
        s.c = canvas.Canvas(f'{name}.pdf', pagesize=A4, invariant=1); s.c.setTitle(title); s.c.setAuthor('Portable Forms'); s.c.setLineWidth(.8)
        s.sec = None; s.y = H - 58; s.t(L, s.y, title, 'B', 17); s.y -= 19
        for line in intro: s.t(L, s.y, line, 'R', 8.5); s.y -= 12
        s.y -= 12
    def t(s, x, y, text, f='R', z=9.5): s.c.setFont(f, z); s.c.drawString(x, y, text)
    def w(s, text, f='R', z=9.5): return pdfmetrics.stringWidth(text, f, z)
    def add(s, kind, label, options=None):
        e = {'page': s.n, 'section': s.sec, 'label': label, 'input': kind}
        if options: e['options'] = options
        s.fields.append(e)
    def foot(s):
        if s.pages > 1: s.t(R - 62, 30, f'Page {s.n} of {s.pages}', 'R', 8)
    def page(s): s.foot(); s.c.showPage(); s.c.setLineWidth(.8); s.n += 1; s.y = H - 56
    def section(s, text, band=True):
        s.sec = text; s.y -= 4
        if band: s.c.setFillGray(.88); s.c.rect(L, s.y - 6, R - L, 19, 0, 1); s.c.setFillGray(0); s.t(L + 7, s.y, text, 'B', 10)
        else: s.t(L, s.y, text, 'B', 11); s.c.line(L, s.y - 5, R, s.y - 5)
        s.y -= 31
    def lines(s, *fs):
        """Label, then a line to write on. Several in one row: (label, kind, share)."""
        x, tot = L, sum(f[2] for f in fs)
        for label, kind, share in fs:
            wd = (R - L - 14 * (len(fs) - 1)) * share / tot; s.t(x, s.y, label); a = x + s.w(label) + 6
            s.c.line(a, s.y - 2, x + wd, s.y - 2); s.add(kind, label); x += wd + 14
        s.y -= 27
    def cells(s, *fs, h=36):
        """Boxed cells with a small label inside."""
        x, tot = L, sum(f[2] for f in fs)
        for label, kind, share in fs:
            wd = (R - L) * share / tot; s.c.rect(x, s.y - h + 14, wd, h); s.t(x + 5, s.y + 4, label, 'R', 7.5); s.add(kind, label); x += wd
        s.y -= h
    def gap(s, n=12): s.y -= n
    def letters(s, label, n, kind='short text', groups=None):
        s.t(L, s.y, label); s.y -= 22; x = L
        for i in range(n):
            s.c.rect(x, s.y, 16, 18); x += 16
            if groups and i + 1 in groups: x += 9
        s.add(kind, label); s.y -= 21
    def choice(s, label, options, many=False, cols=4, other=False):
        s.t(L, s.y, label); s.y -= 19; cw = (R - L) / cols
        for i, o in enumerate(options):
            if i and i % cols == 0: s.y -= 18
            x = L + 4 + (i % cols) * cw
            if many: s.c.rect(x, s.y - 1, 9, 9)
            else: s.c.circle(x + 4.5, s.y + 3.5, 4.7)
            s.t(x + 15, s.y, o)
            if other and i == len(options) - 1: a = x + 21 + s.w(o); s.c.line(a, s.y - 2, min(a + 130, R), s.y - 2)
        s.add('multiple choice' if many else 'single choice', label, options)
        if other: s.add('short text', 'Other (please say)')
        s.y -= 27
    def box(s, label, h=70):
        s.t(L, s.y, label); s.c.rect(L, s.y - 8 - h, R - L, h); s.add('message box', label); s.y -= h + 29
    def scale(s, label, lo, hi, n=5):
        s.t(L, s.y, label); x = L + 250; s.t(x - s.w(lo, 'R', 8) - 6, s.y, lo, 'R', 8)
        for i in range(n): s.c.circle(x + 9 + i * 26, s.y + 3, 8.5); s.t(x + 6 + i * 26, s.y, str(i + 1), 'R', 9)
        s.t(x + 8 + n * 26 - 2, s.y, hi, 'R', 8); s.add('star rating', label); s.y -= 26
    def table(s, label, heads, shares, rows):
        s.t(L, s.y, label); s.y -= 10; tot = sum(shares); h = 21; x = L
        s.c.setFillGray(.93); s.c.rect(L, s.y - h, R - L, h, 0, 1); s.c.setFillGray(0)
        for hd, sh in zip(heads, shares):
            wd = (R - L) * sh / tot; s.t(x + 5, s.y - 14, hd, 'B', 8)
            for r in range(rows + 1): s.c.rect(x, s.y - h * (r + 1), wd, h)
            x += wd
        for r in range(rows):
            for hd in heads: s.add('number' if hd in ('Hours', 'Quantity') else 'short text', f'{hd}, row {r + 1}')
        s.y -= h * (rows + 1) + 24
    def agree(s, *text):
        s.c.rect(L + 1, s.y - 1, 10, 10)
        for i, l in enumerate(text): s.t(L + 20, s.y - 13 * i, l, 'R', 9)
        s.add('I agree', ' '.join(text)); s.y -= 13 * len(text) + 12
    def para(s, *text):
        for l in text: s.t(L, s.y, l, 'R', 9); s.y -= 13
        s.y -= 8
    def sign(s, who='Signature'):
        s.y -= 16; s.c.line(L, s.y, L + 250, s.y); s.c.line(L + 300, s.y, R, s.y); s.t(L, s.y - 12, who, 'R', 8); s.t(L + 300, s.y - 12, 'Date', 'R', 8)
        s.add('signature', who); s.add('date', 'Date'); s.y -= 36
    def done(s):
        assert s.n == s.pages and s.y > 20, (s.name, s.n, s.y); s.foot(); s.c.save(); KEY[s.name] = s.fields; print(s.name, s.pages, 'pages', len(s.fields), 'fields', 'space left', round(s.y))

# 1. One page, no sections
f = Form('1-visit-feedback-no-sections', 'Tell us about your visit', ['It takes two minutes. Leave out what you do not want to answer.'])
f.lines(('Date of visit', 'date', 1), ('Time', 'time', 1))
f.choice('How did you hear about us?', ['Friend', 'Online', 'Walked past', 'Event'])
f.choice('What did you have? Tick all that apply.', ['Coffee', 'Tea', 'Breakfast', 'Lunch', 'Cake', 'Something else'], many=True, cols=3)
for q in ('Food', 'Service', 'Cleanliness', 'Value for money'): f.scale(q, 'Poor', 'Excellent')
f.gap(6); f.choice('Did you wait longer than 15 minutes?', ['Yes', 'No'], cols=6)
f.choice('Would you come again?', ['Yes', 'No', 'Not sure'], cols=6)
f.box('What did you like most?'); f.box('What should we do better?')
f.lines(('Name (optional)', 'short text', 1)); f.lines(('Email (optional)', 'email', 3), ('Phone', 'phone', 2)); f.done()

# 2. One page, sections, boxed cells and letter boxes
f = Form('2-class-registration-sections', 'Class registration', ['Write in BLOCK LETTERS with a black or blue pen. Fields with * must be filled in.'])
f.section('A. PARTICIPANT'); f.letters('Full name *', 30)
f.y -= 4; f.letters('Date of birth * (DD MM YYYY)', 8, 'date', {2, 4}); f.y -= 2
f.choice('Gender', ['Female', 'Male', 'Prefer not to say'], cols=4)
f.cells(('Mobile number *', 'phone', 1), ('Email *', 'email', 2)); f.cells(('Address', 'short text', 3), ('Postal code', 'short text', 1)); f.gap(16)
f.section('B. CLASS'); f.choice('Choose one class *', ['Pottery', 'Drawing', 'Sewing', 'Photography', 'Cooking', 'Woodwork'], cols=3)
f.choice('Days that suit you', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], many=True, cols=7)
f.choice('Level', ['Beginner', 'Some experience', 'Advanced'], cols=3)
f.section('C. EMERGENCY CONTACT'); f.cells(('Name *', 'short text', 2), ('Relationship', 'short text', 1), ('Phone *', 'phone', 1)); f.gap(16)
f.section('D. CONSENT'); f.agree('I agree that photos of the class may be used in the course brochure.'); f.agree('The details above are correct. I accept the class rules. *'); f.sign('Signature of participant, or of a parent if under 18'); f.done()

# 3. Long form, four pages
f = Form('3-volunteer-application-long', 'Volunteer application', ['Four pages. Please fill in every part that applies to you.', 'Write "NA" where a question does not apply.'], 4)
f.section('PART 1: ABOUT YOU', False); f.lines(('Family name', 'short text', 1), ('Given name', 'short text', 1)); f.lines(('Name you like to be called', 'short text', 1))
f.lines(('Date of birth', 'date', 1), ('Nationality', 'short text', 1)); f.lines(('Address', 'short text', 1)); f.lines(('City', 'short text', 2), ('Postal code', 'short text', 1))
f.lines(('Mobile', 'phone', 1), ('Home phone', 'phone', 1)); f.lines(('Email', 'email', 1)); f.choice('Best way to reach you', ['Phone call', 'Text message', 'Email'])
f.section('PART 2: LANGUAGES', False); f.choice('Languages you speak. Tick all that apply.', ['English', 'Mandarin', 'Malay', 'Tamil', 'Other'], many=True, cols=5, other=False)
f.lines(('If other, please say', 'short text', 1)); f.choice('Can you translate for visitors?', ['Yes', 'No'], cols=6)
f.section('PART 3: EMERGENCY CONTACT', False); f.lines(('Name', 'short text', 2), ('Relationship', 'short text', 1)); f.lines(('Phone', 'phone', 1), ('Second phone', 'phone', 1))
f.page(); f.section('PART 4: WORK AND STUDY', False); f.choice('You are now', ['Working', 'Studying', 'Retired', 'Looking for work', 'At home', 'Other'], cols=3)
f.lines(('Job or course', 'short text', 1)); f.lines(('Employer or school', 'short text', 1))
f.table('Volunteer work you have done, latest first', ['Organisation', 'What you did', 'From', 'To'], [3, 4, 1.3, 1.3], 4)
f.table('Training and certificates', ['Name of course', 'Year', 'Valid until'], [4, 1, 1.5], 3)
f.choice('Skills you can bring. Tick all that apply.', ['First aid', 'Driving', 'Cooking', 'Teaching', 'Music', 'Design', 'Computers', 'Repairs', 'Gardening'], many=True, cols=3); f.box('Tell us more about these skills', 78)
f.page(); f.section('PART 5: WHEN AND WHERE', False); f.lines(('You can start from', 'date', 1), ('Hours each week', 'number', 1))
f.choice('Weekdays', ['Morning', 'Afternoon', 'Evening', 'Not at all'], many=True); f.choice('Weekends', ['Morning', 'Afternoon', 'Evening', 'Not at all'], many=True)
f.choice('How long would you like to help?', ['Once', '3 months', '6 months', '1 year or more']); f.choice('Area you prefer', ['North', 'South', 'East', 'West', 'Central', 'Anywhere'], cols=6)
f.section('PART 6: HEALTH AND SAFETY', False); f.choice('Do you have a condition that we should know about?', ['Yes', 'No'], cols=6); f.lines(('If yes, please describe', 'short text', 1))
f.choice('Can you lift 10 kg?', ['Yes', 'No', 'Not sure'], cols=6); f.choice('T-shirt size', ['XS', 'S', 'M', 'L', 'XL', 'XXL'], cols=6)
f.section('PART 7: YOUR REASONS', False); f.box('Why do you want to volunteer with us?', 88); f.box('What would you like to learn?', 60)
f.page(); f.section('PART 8: REFERENCES', False); f.para('Name two people who know you well and are not family members.')
for i in (1, 2): f.t(L, f.y, f'Reference {i}', 'B', 9.5); f.sec = f'PART 8: REFERENCES, Reference {i}'; f.y -= 24; f.lines(('Name', 'short text', 1), ('How they know you', 'short text', 1)); f.lines(('Phone', 'phone', 2), ('Email', 'email', 3)); f.gap(4)
f.section('PART 9: DECLARATION', False); f.para('I declare that:'); f.agree('everything in this application is true and complete.'); f.agree('I will tell the coordinator when something changes.'); f.agree('I agree that my references may be contacted.', 'I know that I can take this back at any time.')
f.agree('I have read the rules for volunteers and I will follow them.'); f.lines(('Full name', 'short text', 1)); f.sign(); f.done()

# 4. Three stages, each filled in by someone else
f = Form('4-equipment-loan-three-stages', 'Equipment loan', ['Stage 1 is for the borrower, stage 2 for the approver, stage 3 for the store.', 'Each stage is signed before the next one starts.'], 2)
f.section('STAGE 1: REQUEST (borrower)'); f.cells(('Name', 'short text', 2), ('Team', 'short text', 1), ('Extension', 'short text', 1)); f.cells(('Email', 'email', 2), ('Needed from', 'date', 1), ('Return by', 'date', 1)); f.gap(16)
f.table('Items', ['Item', 'Quantity', 'What for'], [4, 1, 4], 4); f.choice('Where will it be used?', ['In the office', 'At an event', 'At home'])
f.agree('I will return the items on time and report any damage.'); f.sign('Signature of borrower')
f.section('STAGE 2: APPROVAL (approver only)'); f.choice('Decision', ['Approved', 'Approved with changes', 'Not approved'], cols=3); f.box('Reason or changes', 56); f.gap(8)
f.cells(('Name of approver', 'short text', 2), ('Position', 'short text', 1)); f.sign('Signature of approver')
f.page(); f.section('STAGE 3: HANDOVER AND RETURN (store only)')
f.cells(('Loan number', 'short text', 1), ('Handed over on', 'date', 1), ('Time', 'time', 1)); f.gap(16); f.choice('Checked before handover', ['Works', 'Complete', 'Cables', 'Case'], many=True); f.sign('Signature of store staff'); f.gap(10)
f.cells(('Returned on', 'date', 1), ('Time', 'time', 1), ('Received by', 'short text', 2)); f.gap(16); f.choice('Condition on return', ['Good', 'Worn', 'Damaged', 'Parts missing']); f.box('Notes on the condition', 90)
f.choice('Is a repair needed?', ['Yes', 'No'], cols=6); f.lines(('Cost of repair (SGD)', 'number', 1), ('Loan closed on', 'date', 1)); f.sign('Signature of store staff'); f.done()
# 8. Drawn in other ways than the forms above: written underlines, dots, marks behind the answer, labels above boxes
f = Form('8-room-booking-other-style', 'Room booking request', ['Hand this in at the front desk at least three days before.'])
def written(*fs):
    for i, (label, kind, line) in enumerate(fs): f.t(L + i * 250, f.y, f'{label} {line}'); f.add(kind, label)
    f.y -= 24
def behind(label, options, many=False):
    f.t(L, f.y, label); x = L + 190
    for o in options:
        f.t(x, f.y, o); x += f.w(o) + 7
        if many: f.c.rect(x, f.y - 1, 9, 9)
        else: f.c.circle(x + 4.5, f.y + 3.5, 4.7)
        x += 30
    f.add('multiple choice' if many else 'single choice', label, options); f.y -= 24
def above(*fs):
    x, wd = L, (R - L - 14 * (len(fs) - 1)) / len(fs)
    for label, kind in fs: f.t(x, f.y, label, 'R', 8.5); f.c.rect(x, f.y - 26, wd, 20); f.add(kind, label); x += wd + 14
    f.y -= 48
def below(label, options, many=False):
    f.t(L, f.y, label); f.y -= 17
    for o in options:
        if many: f.c.rect(L + 10, f.y - 1, 9, 9)
        else: f.c.circle(L + 14.5, f.y + 3.5, 4.7)
        f.t(L + 26, f.y, o); f.y -= 16
    f.add('multiple choice' if many else 'single choice', label, options); f.y -= 8
f.sec = 'Your details'; f.t(L, f.y, 'Your details', 'B', 12); f.y -= 22
written(('Name:', 'short text', '_' * 28), ('Department:', 'short text', '_' * 22)); written(('Email address:', 'email', '.' * 40), ('Extension:', 'short text', '.' * 40))
f.gap(8); f.sec = 'The booking'; f.t(L, f.y, 'The booking', 'B', 12); f.y -= 20
above(('Date needed', 'date'), ('Start time', 'time'), ('End time', 'time')); above(('Number of people', 'number'), ('Name of the event', 'short text'))
behind('Is food served?', ['Yes', 'No']); behind('Is anyone coming from outside?', ['Yes', 'No', 'Not sure'])
below('Which room do you want?', ['Small room, up to 6 people', 'Large room, up to 20 people', 'Hall']); below('What do you need in the room?', ['Projector', 'Whiteboard', 'Microphone', 'Extra chairs'], True)
f.box('Anything else we should know?', 60)
f.agree('I will leave the room clean and pay for any damage.'); f.sign('Signature'); f.done()
# 9. A table for everything, as text programs make it: the label in one cell, the answer in the next, and a frame around a note
f = Form('9-visitor-pass-all-in-cells', 'Visitor pass', ['Please fill this in before your visit and bring it with you.'])
def head(text): f.c.rect(L, f.y - 10, R - L, 24); f.c.setFillGray(.88); f.c.rect(L, f.y - 10, R - L, 24, 1, 1); f.c.setFillGray(0); f.t(L + 6, f.y - 2, text, 'B', 10); f.sec = text; f.y -= 24
def pairs(*fs, h=24):
    wd = (R - L) / (2 * len(fs))
    for i, (label, kind) in enumerate(fs):
        x = L + 2 * i * wd; f.c.rect(x, f.y + 14 - h, wd, h); f.c.rect(x + wd, f.y + 14 - h, wd, h); f.t(x + 6, f.y - 2, label); f.add(kind, label)
    f.y -= h
def ticks(label, options, many):
    wd = (R - L) / 4; f.c.rect(L, f.y - 10, wd, 24); f.c.rect(L + wd, f.y - 10, 3 * wd, 24); f.t(L + 6, f.y - 2, label); x = L + wd + 8
    for o in options:
        if many: f.c.rect(x, f.y - 3, 9, 9)
        else: f.c.circle(x + 4.5, f.y + 1.5, 4.7)
        f.t(x + 15, f.y - 2, o); x += 92
    f.add('multiple choice' if many else 'single choice', label, options); f.y -= 24
head('Visitor'); pairs(('Full name', 'short text'), ('Company', 'short text')); pairs(('Mobile', 'phone'), ('Email', 'email')); pairs(('Car number', 'short text'), ('Nationality', 'short text'))
head('Visit'); pairs(('Date of visit', 'date'), ('Arrival time', 'time')); pairs(('Person to meet', 'short text'), ('Number of visitors', 'number'))
ticks('Reason', ['Meeting', 'Delivery', 'Repair', 'Other'], False); ticks('You bring', ['Laptop', 'Camera', 'Tools'], True)
wd = (R - L) / 4; f.c.rect(L, f.y - 66, wd, 80); f.c.rect(L + wd, f.y - 66, 3 * wd, 80); f.t(L + 6, f.y - 2, 'Remarks'); f.add('message box', 'Remarks'); f.y -= 100
f.c.rect(L, f.y - 58, R - L, 72); [f.t(L + 8, f.y - 2 - 14 * i, t, 'R', 9) for i, t in enumerate(['Visitors wear the pass where it can be seen.', 'Visitors stay with the person they meet.', 'Photos are taken only after asking.', 'The pass goes back to the front desk at the end.'])]; f.y -= 84
f.agree('I have read the rules for visitors and follow them.'); f.sign('Signature of visitor'); f.done()
json.dump(KEY, open('expected-fields.json', 'w'), indent=1)
