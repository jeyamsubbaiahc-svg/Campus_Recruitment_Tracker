<?php
/**
 * Seed Script
 * Populates database with deterministic test data:
 * - 8 colleges (mixed tiers)
 * - 6 roles (with eligibility criteria)
 * - 80 candidates (spread across stages, colleges, roles)
 */

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../lib/db.php';

echo "========================================\n";
echo "  IMS Campus Recruitment - Seeder\n";
echo "========================================\n\n";

try {
    $pdo = getDbConnection();
    echo "✓ Database connection established\n\n";

    // Seed colleges
    echo "Seeding colleges...\n";
    $colleges = [
        [
            'name' => 'Indian Institute of Technology Delhi',
            'code' => 'IITD',
            'city' => 'New Delhi',
            'state' => 'Delhi',
            'country' => 'India',
            'contact_person' => 'Prof. Rajesh Kumar',
            'contact_email' => 'placement@iitd.ac.in',
            'contact_phone' => '+91-11-2659-7135',
            'tier' => 1,
            'is_active' => 1,
        ],
        [
            'name' => 'Indian Institute of Technology Bombay',
            'code' => 'IITB',
            'city' => 'Mumbai',
            'state' => 'Maharashtra',
            'country' => 'India',
            'contact_person' => 'Dr. Sunita Sharma',
            'contact_email' => 'placement@iitb.ac.in',
            'contact_phone' => '+91-22-2576-7000',
            'tier' => 1,
            'is_active' => 1,
        ],
        [
            'name' => 'Birla Institute of Technology and Science Pilani',
            'code' => 'BITS',
            'city' => 'Pilani',
            'state' => 'Rajasthan',
            'country' => 'India',
            'contact_person' => 'Prof. Amit Singh',
            'contact_email' => 'placement@pilani.bits-pilani.ac.in',
            'contact_phone' => '+91-1596-242-200',
            'tier' => 1,
            'is_active' => 1,
        ],
        [
            'name' => 'Delhi Technological University',
            'code' => 'DTU',
            'city' => 'New Delhi',
            'state' => 'Delhi',
            'country' => 'India',
            'contact_person' => 'Dr. Neha Gupta',
            'contact_email' => 'placement@dtu.ac.in',
            'contact_phone' => '+91-11-2787-1048',
            'tier' => 2,
            'is_active' => 1,
        ],
        [
            'name' => 'Netaji Subhas University of Technology',
            'code' => 'NSUT',
            'city' => 'New Delhi',
            'state' => 'Delhi',
            'country' => 'India',
            'contact_person' => 'Prof. Vikram Singh',
            'contact_email' => 'placement@nsut.ac.in',
            'contact_phone' => '+91-11-2509-9200',
            'tier' => 2,
            'is_active' => 1,
        ],
        [
            'name' => 'Vellore Institute of Technology',
            'code' => 'VIT',
            'city' => 'Vellore',
            'state' => 'Tamil Nadu',
            'country' => 'India',
            'contact_person' => 'Dr. Priya Rajan',
            'contact_email' => 'placement@vit.ac.in',
            'contact_phone' => '+91-416-220-2020',
            'tier' => 2,
            'is_active' => 1,
        ],
        [
            'name' => 'Manipal Institute of Technology',
            'code' => 'MIT',
            'city' => 'Manipal',
            'state' => 'Karnataka',
            'country' => 'India',
            'contact_person' => 'Prof. Arun Kumar',
            'contact_email' => 'placement@manipal.edu',
            'contact_phone' => '+91-820-292-3300',
            'tier' => 3,
            'is_active' => 1,
        ],
        [
            'name' => 'SRM Institute of Science and Technology',
            'code' => 'SRM',
            'city' => 'Chennai',
            'state' => 'Tamil Nadu',
            'country' => 'India',
            'contact_person' => 'Dr. Lakshmi Narayan',
            'contact_email' => 'placement@srmist.edu.in',
            'contact_phone' => '+91-44-2745-2270',
            'tier' => 3,
            'is_active' => 1,
        ],
    ];

    $stmt = $pdo->prepare("
        INSERT INTO colleges (name, code, city, state, country, contact_person, contact_email, contact_phone, tier, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        ON DUPLICATE KEY UPDATE
            name = VALUES(name),
            city = VALUES(city),
            state = VALUES(state),
            country = VALUES(country),
            contact_person = VALUES(contact_person),
            contact_email = VALUES(contact_email),
            contact_phone = VALUES(contact_phone),
            tier = VALUES(tier),
            is_active = VALUES(is_active)
    ");

    $collegeIds = [];
    foreach ($colleges as $college) {
        $stmt->execute(array_values($college));
        $collegeIds[] = $pdo->lastInsertId();
    }
    echo "✓ " . count($colleges) . " colleges seeded\n";

    // Seed roles
    echo "\nSeeding roles...\n";
    $roles = [
        [
            'title' => 'Software Development Engineer',
            'department' => 'Engineering',
            'description' => 'Full-stack development role working on scalable web applications',
            'min_percentage' => 70.0,
            'min_cgpa' => 7.0,
            'allowed_branches' => json_encode(['Computer Science', 'Information Technology', 'Software Engineering']),
            'ai_keywords' => json_encode(['JavaScript', 'React', 'Node.js', 'Python', 'Java', 'SQL', 'Git', 'REST API', 'Database Design', 'Data Structures']),
            'is_active' => 1,
        ],
        [
            'title' => 'Frontend Developer',
            'department' => 'Engineering',
            'description' => 'Frontend specialist building responsive user interfaces',
            'min_percentage' => 65.0,
            'min_cgpa' => 6.5,
            'allowed_branches' => json_encode(['Computer Science', 'Information Technology', 'Electronics']),
            'ai_keywords' => json_encode(['React', 'Vue.js', 'TypeScript', 'CSS', 'HTML', 'Redux', 'Webpack', 'Jest', 'Responsive Design', 'UI/UX']),
            'is_active' => 1,
        ],
        [
            'title' => 'Backend Developer',
            'department' => 'Engineering',
            'description' => 'Backend specialist building APIs and microservices',
            'min_percentage' => 70.0,
            'min_cgpa' => 7.0,
            'allowed_branches' => json_encode(['Computer Science', 'Information Technology']),
            'ai_keywords' => json_encode(['Node.js', 'Python', 'Java', 'Go', 'PostgreSQL', 'MongoDB', 'Redis', 'Docker', 'Kubernetes', 'Microservices', 'GraphQL']),
            'is_active' => 1,
        ],
        [
            'title' => 'Data Analyst',
            'department' => 'Data Science',
            'description' => 'Analyze data and build dashboards for business insights',
            'min_percentage' => 65.0,
            'min_cgpa' => 6.5,
            'allowed_branches' => json_encode(['Computer Science', 'Information Technology', 'Electronics', 'Mathematics', 'Statistics']),
            'ai_keywords' => json_encode(['Python', 'SQL', 'Pandas', 'NumPy', 'Tableau', 'Power BI', 'Statistics', 'Machine Learning', 'Data Visualization', 'Excel']),
            'is_active' => 1,
        ],
        [
            'title' => 'DevOps Engineer',
            'department' => 'Engineering',
            'description' => 'Infrastructure automation and CI/CD pipeline management',
            'min_percentage' => 70.0,
            'min_cgpa' => 7.0,
            'allowed_branches' => json_encode(['Computer Science', 'Information Technology']),
            'ai_keywords' => json_encode(['Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Terraform', 'Jenkins', 'GitLab CI', 'Prometheus', 'Grafana', 'Linux', 'Shell Scripting']),
            'is_active' => 1,
        ],
        [
            'title' => 'Mobile App Developer',
            'department' => 'Engineering',
            'description' => 'Cross-platform mobile application development',
            'min_percentage' => 65.0,
            'min_cgpa' => 6.5,
            'allowed_branches' => json_encode(['Computer Science', 'Information Technology', 'Electronics']),
            'ai_keywords' => json_encode(['React Native', 'Flutter', 'Dart', 'Swift', 'Kotlin', 'Firebase', 'REST API', 'Mobile UI', 'App Store', 'Play Store']),
            'is_active' => 1,
        ],
    ];

    $stmt = $pdo->prepare("
        INSERT INTO roles (title, department, description, min_percentage, min_cgpa, allowed_branches, ai_keywords, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
        ON DUPLICATE KEY UPDATE
            title = VALUES(title),
            department = VALUES(department),
            description = VALUES(description),
            min_percentage = VALUES(min_percentage),
            min_cgpa = VALUES(min_cgpa),
            allowed_branches = VALUES(allowed_branches),
            ai_keywords = VALUES(ai_keywords),
            is_active = VALUES(is_active)
    ");

    $roleIds = [];
    foreach ($roles as $role) {
        $stmt->execute(array_values($role));
        $roleIds[] = $pdo->lastInsertId();
    }
    echo "✓ " . count($roles) . " roles seeded\n";

    // Seed candidates
    echo "\nSeeding candidates...\n";

    $firstNames = ['Aarav', 'Aditya', 'Akash', 'Amit', 'Ankit', 'Arjun', 'Arnav', 'Ayush', 'Dev', 'Dhruv', 'Harsh', 'Ishaan', 'Karan', 'Kunal', 'Manish', 'Nikhil', 'Pranav', 'Rahul', 'Rohan', 'Sahil', 'Sameer', 'Sanjay', 'Shubham', 'Siddharth', 'Tanish', 'Varun', 'Vikram', 'Vivek', 'Yash', 'Abhishek'];
    $lastNames = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Kumar', 'Agarwal', 'Jain', 'Patel', 'Shah', 'Reddy', 'Nair', 'Iyer', 'Rao', 'Mehta', 'Desai', 'Chopra', 'Malhotra', 'Kapoor', 'Bansal', 'Mittal', 'Goel', 'Arora', 'Bhatia', 'Saxena', 'Mishra', 'Tiwari', 'Pandey', 'Dubey', 'Trivedi', 'Chaturvedi'];
    $branches = ['Computer Science', 'Information Technology', 'Electronics', 'Electrical', 'Mechanical', 'Civil', 'Chemical', 'Mathematics', 'Statistics', 'Software Engineering'];
    $sources = ['Career Fair', 'Website', 'Referral', 'LinkedIn', 'Campus Drive', 'Hackathon', 'Job Portal', 'Alumni'];
    $stages = ['applied', 'screened', 'test_sent', 'test_completed', 'interview_scheduled', 'interviewed', 'selected', 'offer_sent', 'joined', 'dropped'];
    $screeningStatuses = ['passed', 'failed', 'pending'];

    // Skills pool
    $skillsPool = [
        'JavaScript', 'TypeScript', 'React', 'Vue.js', 'Node.js', 'Express', 'Python', 'Django', 'FastAPI',
        'Java', 'Spring Boot', 'C++', 'Go', 'Rust', 'SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis',
        'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Terraform', 'Git', 'GitHub Actions', 'Jenkins',
        'HTML', 'CSS', 'Tailwind', 'Sass', 'Webpack', 'Vite', 'Jest', 'Cypress', 'Testing Library',
        'GraphQL', 'REST API', 'Microservices', 'System Design', 'Data Structures', 'Algorithms',
        'Machine Learning', 'TensorFlow', 'PyTorch', 'Pandas', 'NumPy', 'Tableau', 'Power BI',
        'Flutter', 'Dart', 'React Native', 'Swift', 'Kotlin', 'Firebase', 'CI/CD', 'Linux', 'Shell'
    ];

    // Projects pool
    $projectsPool = [
        ['E-commerce Platform', 'Full-stack MERN stack application with payment integration, admin dashboard, and real-time inventory', 'React, Node.js, MongoDB, Stripe', 'https://github.com/example/ecommerce'],
        ['Task Management App', 'Real-time collaborative task manager with WebSocket support', 'React, Socket.io, Express, PostgreSQL', 'https://github.com/example/taskmanager'],
        ['Weather Dashboard', 'Weather forecasting app with location-based data and historical trends', 'Vue.js, OpenWeather API, Chart.js', 'https://github.com/example/weather'],
        ['Chat Application', 'Real-time messaging app with channels, direct messages, and file sharing', 'React Native, Firebase, Redux', 'https://github.com/example/chat'],
        ['Portfolio Website', 'Personal portfolio with blog, project showcase, and contact form', 'Next.js, Tailwind, Contentful', 'https://github.com/example/portfolio'],
        ['Expense Tracker', 'Personal finance tracker with budgets, categories, and reports', 'Flutter, Dart, SQLite, Provider', 'https://github.com/example/expense'],
        ['API Gateway', 'Microservices API gateway with rate limiting, auth, and monitoring', 'Go, Kong, Prometheus, Grafana', 'https://github.com/example/apigateway'],
        ['ML Image Classifier', 'Image classification model with web interface for predictions', 'Python, TensorFlow, FastAPI, React', 'https://github.com/example/mlclassifier'],
    ];

    // Achievements pool
    $achievementsPool = [
        ['Hackathon Winner', 'Won 1st place in College Hackathon 2024', '2024-03-15'],
        ['Dean\'s List', 'Academic excellence for 3 consecutive semesters', '2023-12-01'],
        ['Best Project Award', 'Awarded best final year project in Computer Science', '2024-05-20'],
        ['CodeChef 5-Star', 'Achieved 5-star rating on CodeChef competitive programming', '2024-01-10'],
        ['Google DSC Lead', 'Served as Developer Student Club Lead for 2023-24', '2023-08-01'],
        ['Research Paper', 'Published paper in International Conference on AI', '2024-02-15'],
        ['Internship Excellence', 'Received excellence award during summer internship', '2023-07-30'],
        ['Open Source Contributor', 'Regular contributor to popular open-source projects', '2024-04-01'],
    ];

    $stmt = $pdo->prepare("
        INSERT INTO candidates (
            full_name, email, phone, college_id, role_id, graduation_year, branch,
            percentage, cgpa, resume_url, linkedin_url, github_url, portfolio_url,
            skills, projects, achievements, source, notes, stage, ai_score, screening_status,
            screening_details, applied_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    ");

    $stageWeights = [
        'applied' => 20,
        'screened' => 15,
        'test_sent' => 10,
        'test_completed' => 10,
        'interview_scheduled' => 8,
        'interviewed' => 8,
        'selected' => 8,
        'offer_sent' => 8,
        'joined' => 8,
        'dropped' => 5,
    ];

    // Create weighted stage array
    $weightedStages = [];
    foreach ($stageWeights as $stage => $weight) {
        for ($i = 0; $i < $weight; $i++) {
            $weightedStages[] = $stage;
        }
    }

    // Deterministic random using seed
    $seed = 12345;
    function seededRandom(&$seed) {
        $seed = ($seed * 1103515245 + 12345) % 2147483648;
        return $seed / 2147483648;
    }

    $candidatesCreated = 0;
    $targetCount = 80;

    for ($i = 0; $i < $targetCount; $i++) {
        $fn = $firstNames[floor(seededRandom($seed) * count($firstNames))];
        $ln = $lastNames[floor(seededRandom($seed) * count($lastNames))];
        $name = $fn . ' ' . $ln;
        $email = strtolower($fn . '.' . $ln . $i) . '@student.edu';
        $phone = '+91-' . (7000000000 + floor(seededRandom($seed) * 2999999999));

        $collegeId = $collegeIds[floor(seededRandom($seed) * count($collegeIds))];
        $roleId = $roleIds[floor(seededRandom($seed) * count($roleIds))];
        $gradYear = 2024 + floor(seededRandom($seed) * 2); // 2024 or 2025
        $branch = $branches[floor(seededRandom($seed) * count($branches))];

        // Percentage: 55-95
        $percentage = round(55 + seededRandom($seed) * 40, 1);
        // CGPA: 5.5-9.8
        $cgpa = round(5.5 + seededRandom($seed) * 4.3, 1);

        $source = $sources[floor(seededRandom($seed) * count($sources))];
        $stage = $weightedStages[floor(seededRandom($seed) * count($weightedStages))];

        // AI score based on stage (later stages have higher scores)
        $stageIndex = array_search($stage, $stages);
        $baseScore = max(0, 30 + $stageIndex * 7);
        $aiScore = min(100, max(0, $baseScore + floor(seededRandom($seed) * 30) - 15));

        // Screening status
        if ($stage === 'applied') {
            $screeningStatus = 'pending';
        } elseif (in_array($stage, ['dropped'])) {
            $screeningStatus = 'failed';
        } else {
            $screeningStatus = seededRandom($seed) > 0.1 ? 'passed' : 'failed';
        }

        // Skills (3-8 random skills)
        $numSkills = 3 + floor(seededRandom($seed) * 6);
        $candidateSkills = [];
        $shuffledSkills = $skillsPool;
        shuffle($shuffledSkills);
        for ($s = 0; $s < $numSkills; $s++) {
            $candidateSkills[] = $shuffledSkills[$s];
        }

        // Projects (1-3 random projects)
        $numProjects = 1 + floor(seededRandom($seed) * 3);
        $candidateProjects = [];
        $shuffledProjects = $projectsPool;
        shuffle($shuffledProjects);
        for ($p = 0; $p < $numProjects; $p++) {
            $proj = $shuffledProjects[$p];
            $candidateProjects[] = [
                'name' => $proj[0],
                'description' => $proj[1],
                'tech_stack' => $proj[2],
                'link' => $proj[3],
            ];
        }

        // Achievements (0-2 random achievements)
        $numAchievements = floor(seededRandom($seed) * 3);
        $candidateAchievements = [];
        $shuffledAchievements = $achievementsPool;
        shuffle($shuffledAchievements);
        for ($a = 0; $a < $numAchievements; $a++) {
            $ach = $shuffledAchievements[$a];
            $candidateAchievements[] = [
                'title' => $ach[0],
                'description' => $ach[1],
                'date' => $ach[2],
            ];
        }

        // Screening details
        $screeningDetails = [
            ['gate' => 'min_percentage', 'passed' => $percentage >= 60, 'expected' => '60%', 'actual' => $percentage . '%', 'details' => $percentage >= 60 ? 'Meets minimum percentage' : 'Below minimum percentage', 'screened_at' => date('Y-m-d H:i:s', strtotime('-30 days'))],
            ['gate' => 'min_cgpa', 'passed' => $cgpa >= 6.5, 'expected' => '6.5/10', 'actual' => $cgpa . '/10', 'details' => $cgpa >= 6.5 ? 'Meets minimum CGPA' : 'Below minimum CGPA', 'screened_at' => date('Y-m-d H:i:s', strtotime('-30 days'))],
            ['gate' => 'allowed_branches', 'passed' => in_array($branch, ['Computer Science', 'Information Technology', 'Electronics']), 'expected' => 'CS/IT/ECE', 'actual' => $branch, 'details' => in_array($branch, ['Computer Science', 'Information Technology', 'Electronics']) ? 'Branch allowed' : 'Branch not in allowed list', 'screened_at' => date('Y-m-d H:i:s', strtotime('-30 days'))],
            ['gate' => 'graduation_year', 'passed' => $gradYear >= 2024, 'expected' => '2024+', 'actual' => (string)$gradYear, 'details' => $gradYear >= 2024 ? 'Graduation year allowed' : 'Graduation year not allowed', 'screened_at' => date('Y-m-d H:i:s', strtotime('-30 days'))],
            ['gate' => 'ai_score', 'passed' => $aiScore >= 50, 'expected' => '50/100', 'actual' => $aiScore . '/100', 'details' => $aiScore >= 50 ? 'AI score above threshold' : 'AI score below threshold', 'screened_at' => date('Y-m-d H:i:s', strtotime('-30 days'))],
        ];

        $appliedAt = date('Y-m-d H:i:s', strtotime('-' . floor(seededRandom($seed) * 60) . ' days'));

        $stmt->execute([
            $name,
            $email,
            $phone,
            $collegeId,
            $roleId,
            $gradYear,
            $branch,
            $percentage,
            $cgpa,
            'https://example.com/resume_' . $i . '.pdf',
            'https://linkedin.com/in/' . strtolower($fn . $ln . $i),
            'https://github.com/' . strtolower($fn . $ln . $i),
            'https://' . strtolower($fn . $ln . $i) . '.dev',
            json_encode($candidateSkills),
            json_encode($candidateProjects),
            json_encode($candidateAchievements),
            $source,
            'Seeded candidate for testing',
            $stage,
            $aiScore,
            $screeningStatus,
            json_encode($screeningDetails),
            $appliedAt,
        ]);

        $candidateId = $pdo->lastInsertId();

        // Add stage history
        $historyStmt = $pdo->prepare("
            INSERT INTO stage_history (candidate_id, from_stage, to_stage, changed_by, changed_by_name, reason, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ");

        // Initial applied stage
        $historyStmt->execute([$candidateId, null, 'applied', 1, 'System', 'Application submitted', $appliedAt]);

        // Add transitions for stages after applied
        $stageOrder = ['applied', 'screened', 'test_sent', 'test_completed', 'interview_scheduled', 'interviewed', 'selected', 'offer_sent', 'joined'];
        $currentStageIndex = array_search($stage, $stageOrder);

        if ($currentStageIndex > 0) {
            $daysAgo = floor(seededRandom($seed) * 30);
            for ($si = 1; $si <= $currentStageIndex; $si++) {
                $fromStage = $stageOrder[$si - 1];
                $toStage = $stageOrder[$si];
                $changedAt = date('Y-m-d H:i:s', strtotime($appliedAt . ' +' . ($si * 3 + floor(seededRandom($seed) * 5)) . ' days'));

                $reasons = [
                    'applied->screened' => 'Passed eligibility screening',
                    'screened->test_sent' => 'Test link sent',
                    'test_sent->test_completed' => 'Test completed with score ' . (60 + floor(seededRandom($seed) * 40)),
                    'test_completed->interview_scheduled' => 'Interview scheduled',
                    'interview_scheduled->interviewed' => 'Interview completed - ' . ['Strong', 'Good', 'Average'][floor(seededRandom($seed) * 3)] . ' performance',
                    'interviewed->selected' => 'Selected for offer',
                    'selected->offer_sent' => 'Offer letter sent',
                    'offer_sent->joined' => 'Candidate joined',
                ];

                $key = $fromStage . '->' . $toStage;
                $reason = $reasons[$key] ?? 'Stage transition';

                $historyStmt->execute([$candidateId, $fromStage, $toStage, 1, 'System', $reason, $changedAt]);
            }
        }

        if ($stage === 'dropped') {
            $dropReasons = ['Declined offer', 'Accepted other offer', 'Personal reasons', 'No response', 'Failed background check'];
            $dropAt = date('Y-m-d H:i:s', strtotime($appliedAt . ' +' . floor(seededRandom($seed) * 45) . ' days'));
            $historyStmt->execute([$candidateId, $stageOrder[$currentStageIndex] ?? 'applied', 'dropped', 1, 'System', $dropReasons[floor(seededRandom($seed) * count($dropReasons))], $dropAt]);
        }

        $candidatesCreated++;

        if ($candidatesCreated % 20 === 0) {
            echo "  Created $candidatesCreated candidates...\n";
        }
    }

    echo "\n✓ $candidatesCreated candidates seeded\n";

    // Print summary
    echo "\n========================================\n";
    echo "  Seeding Complete!\n";
    echo "========================================\n\n";
    echo "Summary:\n";
    echo "  Colleges: " . count($colleges) . "\n";
    echo "  Roles: " . count($roles) . "\n";
    echo "  Candidates: $candidatesCreated\n\n";

    // Stage distribution
    $stmt = $pdo->query("SELECT stage, COUNT(*) as count FROM candidates GROUP BY stage ORDER BY count DESC");
    echo "Stage Distribution:\n";
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        echo "  {$row['stage']}: {$row['count']}\n";
    }

    echo "\nCollege Distribution:\n";
    $stmt = $pdo->query("SELECT c.name, COUNT(*) as count FROM candidates ca JOIN colleges c ON ca.college_id = c.id GROUP BY c.id ORDER BY count DESC");
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        echo "  {$row['name']}: {$row['count']}\n";
    }

    echo "\nRole Distribution:\n";
    $stmt = $pdo->query("SELECT r.title, COUNT(*) as count FROM candidates ca JOIN roles r ON ca.role_id = r.id GROUP BY r.id ORDER BY count DESC");
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        echo "  {$row['title']}: {$row['count']}\n";
    }

    echo "\n";

} catch (Exception $e) {
    echo "\n✗ Seeding failed: " . $e->getMessage() . "\n";
    echo "Stack trace:\n" . $e->getTraceAsString() . "\n";
    exit(1);
}