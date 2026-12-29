// Seeds one failing job with a failing test, so build, run and test metrics exist.
import hudson.model.FreeStyleProject
import hudson.tasks.Shell
import hudson.tasks.junit.JUnitResultArchiver
import jenkins.model.Jenkins

def jenkins = Jenkins.get()
if (jenkins.getItem('failing-job') == null) {
    def job = jenkins.createProject(FreeStyleProject, 'failing-job')
    job.buildersList.add(new Shell('''
echo '<testsuite name="s" tests="1" failures="1"><testcase classname="c" name="t"><failure message="boom"/></testcase></testsuite>' > report.xml
exit 1
'''))
    job.publishersList.add(new JUnitResultArchiver('report.xml'))
    job.save()
    job.scheduleBuild2(0)
}
