@browser
Feature: A parent's recorded voice says the lines they have recorded
  The youngest players do not read, so the voice tells them what to do. A parent can
  record it one line at a time. The device speaks every line that is not recorded.

  Background:
    Given a parent has recorded only "How many more to make 5?"
    And the file they made for "Get 2 stars on Make 10, level 1." is broken

  Scenario: A recorded line plays, and the device speaks the rest
    Given "Comet", age 5, plays on the tablet
    When "Comet" starts Make 10 on the tablet
    Then the tablet says "Fill the rocket." and how many blocks there are, and then plays the recording

  Scenario: A recording plays without the internet
    Given "Comet", age 5, plays on the tablet
    And the tablet goes offline
    When "Comet" starts Make 10 on the tablet
    Then the tablet says "Fill the rocket." and how many blocks there are, and then plays the recording

  Scenario: The device speaks a line whose recording is broken
    Given "Comet", age 5, plays on the tablet
    When "Comet" opens their card on the tablet
    And "Comet" taps the badge "Making 5" on the tablet
    Then the tablet says "Making 5." and then "Get 2 stars on Make 10, level 1."

  Scenario: With the sound effects off, a recording still plays
    Given "Comet", age 5, plays on the tablet
    And a parent has switched the sound effects off on the tablet
    When "Comet" starts Make 10 on the tablet
    Then the tablet says "Fill the rocket." and how many blocks there are, and then plays the recording

  Scenario: With the voice off, nothing is said
    Given "Comet", age 5, plays on the tablet
    And a parent has switched the voice off on the tablet
    When "Comet" starts Make 10 on the tablet
    Then the tablet says nothing
